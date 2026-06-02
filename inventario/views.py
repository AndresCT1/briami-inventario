from collections import defaultdict
from datetime import datetime, timedelta

from django.db.models import (
    Sum, F, DecimalField, ExpressionWrapper,
    Count, Case, When, IntegerField
)
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.views import TokenObtainPairView

from pathlib import Path

from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, HRFlowable, Image as RLImage
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT

LOGO_PATH = str(Path(__file__).parent.parent / 'logo' / 'logo_briami.jpg')

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

from .models import (
    Usuario, Categoria, Proveedor,
    Producto, MovimientoInventario, DetalleMovimiento
)
from .serializers import (
    UsuarioSerializer, UsuarioPerfilSerializer,
    CategoriaSerializer,
    ProveedorSerializer,
    ProductoSerializer, ProductoListSerializer,
    MovimientoInventarioSerializer, MovimientoInventarioCreateSerializer,
    KardexLineaSerializer,
)


# ─────────────────────────────────────────────
# PAGINACIÓN
# ─────────────────────────────────────────────
class InventarioPagination(PageNumberPagination):
    page_size              = 20
    page_size_query_param  = 'page_size'
    max_page_size          = 200


# ─────────────────────────────────────────────
# PERMISOS PERSONALIZADOS
# ─────────────────────────────────────────────
class EsAdmin(IsAuthenticated):
    """Solo permite acceso a usuarios con rol ADMIN."""
    def has_permission(self, request, view):
        return (
            super().has_permission(request, view)
            and request.user.rol == 'ADMIN'
        )


# ─────────────────────────────────────────────
# DASHBOARD
# ─────────────────────────────────────────────
class DashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        hoy = timezone.now().date()

        productos_qs = Producto.objects.filter(activo=True)

        valorizacion = productos_qs.aggregate(
            total=Sum(
                ExpressionWrapper(
                    F('stock_actual') * F('costo_promedio'),
                    output_field=DecimalField(max_digits=16, decimal_places=2)
                )
            )
        )['total'] or 0

        # Conteos de movimientos en una sola consulta DB
        mov_counts = MovimientoInventario.objects.aggregate(
            hoy      = Count(Case(When(fecha=hoy,         then=1), output_field=IntegerField())),
            entradas = Count(Case(When(tipo='ENTRADA',    then=1), output_field=IntegerField())),
            salidas  = Count(Case(When(tipo='SALIDA',     then=1), output_field=IntegerField())),
            ajustes  = Count(Case(When(tipo='AJUSTE',     then=1), output_field=IntegerField())),
        )

        # Datos de stock para las gráficas (una consulta DB)
        stock_productos = list(
            productos_qs.values(
                'id', 'codigo', 'nombre', 'stock_actual', 'stock_minimo', 'costo_promedio'
            )
        )
        for p in stock_productos:
            stock  = float(p['stock_actual'])
            minimo = float(p['stock_minimo'])
            costo  = float(p['costo_promedio'])
            p['stock_actual']  = stock
            p['stock_minimo']  = minimo
            p['costo_promedio'] = costo
            p['bajo_minimo']   = stock <= minimo
            p['valorizacion']  = round(stock * costo, 2)

        bajo_minimo_lista = [p for p in stock_productos if p['bajo_minimo']]
        top_valorizacion  = sorted(
            stock_productos, key=lambda p: p['valorizacion'], reverse=True
        )[:5]

        # Valorización agrupada por categoría (para gráfico de barras)
        stock_por_categoria = list(
            productos_qs.select_related('categoria').values('categoria__nombre').annotate(
                valorizacion=Sum(
                    ExpressionWrapper(
                        F('stock_actual') * F('costo_promedio'),
                        output_field=DecimalField(max_digits=18, decimal_places=2)
                    )
                ),
                total=Count('id'),
            ).order_by('-valorizacion')
        )
        for c in stock_por_categoria:
            c['valorizacion'] = round(float(c['valorizacion'] or 0), 2)

        # Actividad diaria últimos 30 días (para gráfico de tendencia)
        hace_30 = hoy - timedelta(days=29)
        raw_mov = (
            MovimientoInventario.objects
            .filter(fecha__gte=hace_30)
            .values('fecha', 'tipo')
            .annotate(total=Count('id'))
        )
        mov_por_dia = defaultdict(lambda: {'ENTRADA': 0, 'SALIDA': 0, 'AJUSTE': 0})
        for m in raw_mov:
            mov_por_dia[str(m['fecha'])][m['tipo']] = m['total']

        mov_30_dias = [
            {
                'dia':      (hoy - timedelta(days=i)).strftime('%d/%m'),
                'entradas': mov_por_dia[str(hoy - timedelta(days=i))]['ENTRADA'],
                'salidas':  mov_por_dia[str(hoy - timedelta(days=i))]['SALIDA'],
                'ajustes':  mov_por_dia[str(hoy - timedelta(days=i))]['AJUSTE'],
            }
            for i in range(29, -1, -1)
        ]

        return Response({
            'total_productos':       len(stock_productos),
            'productos_bajo_minimo': len(bajo_minimo_lista),
            'total_categorias':      Categoria.objects.count(),
            'total_proveedores':     Proveedor.objects.count(),
            'movimientos_hoy':       mov_counts['hoy'],
            'valorizacion_total':    round(float(valorizacion), 2),
            'stock_productos':       stock_productos,
            'bajo_minimo_lista':     bajo_minimo_lista,
            'stock_por_categoria':   stock_por_categoria,
            'mov_30_dias':           mov_30_dias,
            'top_valorizacion':      top_valorizacion,
            'movimientos_por_tipo': {
                'ENTRADA': mov_counts['entradas'],
                'SALIDA':  mov_counts['salidas'],
                'AJUSTE':  mov_counts['ajustes'],
            },
        })


# ─────────────────────────────────────────────
# PERFIL DEL USUARIO AUTENTICADO
# ─────────────────────────────────────────────
class PerfilView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UsuarioPerfilSerializer(request.user)
        return Response(serializer.data)


# ─────────────────────────────────────────────
# LOGOUT (invalida el refresh token en la blacklist)
# ─────────────────────────────────────────────
class LoginView(TokenObtainPairView):
    """Extiende el login JWT para registrar en AuditLog."""
    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            try:
                from .models import AuditLog
                user = Usuario.objects.get(username=request.data.get('username', ''))
                AuditLog.objects.create(
                    usuario     = user,
                    accion      = 'LOGIN',
                    descripcion = f'Inicio de sesion exitoso: {user.username}',
                    ip_address  = _get_ip(request),
                    extra       = {'rol': user.rol},
                )
            except Exception:
                pass
        return response


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                RefreshToken(refresh_token).blacklist()
            except TokenError:
                pass
        try:
            from .models import AuditLog
            AuditLog.objects.create(
                usuario     = request.user,
                accion      = 'LOGOUT',
                descripcion = f'Cierre de sesion: {request.user.username}',
                ip_address  = _get_ip(request),
            )
        except Exception:
            pass
        return Response(status=status.HTTP_205_RESET_CONTENT)


# ─────────────────────────────────────────────
# USUARIOS (solo ADMIN)
# ─────────────────────────────────────────────
class UsuarioViewSet(viewsets.ModelViewSet):
    queryset           = Usuario.objects.all().order_by('nombre_completo')
    serializer_class   = UsuarioSerializer
    permission_classes = [EsAdmin]
    filter_backends    = [filters.SearchFilter]
    search_fields      = ['username', 'nombre_completo']

    def get_queryset(self):
        qs = super().get_queryset()
        rol = self.request.query_params.get('rol')
        if rol:
            qs = qs.filter(rol=rol)
        return qs


# ─────────────────────────────────────────────
# CATEGORÍAS
# ─────────────────────────────────────────────
class CategoriaViewSet(viewsets.ModelViewSet):
    queryset           = Categoria.objects.all().order_by('nombre')
    serializer_class   = CategoriaSerializer
    permission_classes = [IsAuthenticated]
    filter_backends    = [filters.SearchFilter]
    search_fields      = ['nombre']

    def destroy(self, request, *args, **kwargs):
        categoria = self.get_object()
        if categoria.productos.filter(activo=True).exists():
            return Response(
                {'error': 'No se puede eliminar una categoría con productos activos.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        return super().destroy(request, *args, **kwargs)


# ─────────────────────────────────────────────
# PROVEEDORES
# ─────────────────────────────────────────────
class ProveedorViewSet(viewsets.ModelViewSet):
    queryset           = Proveedor.objects.all().order_by('nombre')
    serializer_class   = ProveedorSerializer
    permission_classes = [IsAuthenticated]
    filter_backends    = [filters.SearchFilter]
    search_fields      = ['nombre', 'ruc']


# ─────────────────────────────────────────────
# PRODUCTOS
# ─────────────────────────────────────────────
class ProductoViewSet(viewsets.ModelViewSet):
    queryset           = Producto.objects.select_related('categoria').order_by('nombre')
    permission_classes = [IsAuthenticated]
    filter_backends    = [filters.SearchFilter, filters.OrderingFilter]
    search_fields      = ['nombre', 'codigo', 'categoria__nombre']
    ordering_fields    = ['nombre', 'stock_actual', 'costo_promedio']
    pagination_class   = InventarioPagination

    def get_serializer_class(self):
        if self.action == 'list':
            return ProductoListSerializer
        return ProductoSerializer

    def get_queryset(self):
        qs        = super().get_queryset()
        categoria = self.request.query_params.get('categoria')
        activo    = self.request.query_params.get('activo')
        bajo_min  = self.request.query_params.get('bajo_minimo')

        if categoria:
            qs = qs.filter(categoria_id=categoria)
        if activo is not None:
            qs = qs.filter(activo=activo.lower() == 'true')
        if bajo_min == 'true':
            qs = qs.filter(stock_actual__lte=F('stock_minimo'))

        return qs

    def destroy(self, request, *args, **kwargs):
        """Baja lógica en lugar de eliminación física."""
        producto = self.get_object()
        producto.activo = False
        producto.save()
        return Response(
            {'mensaje': f"Producto '{producto.nombre}' desactivado correctamente."},
            status=status.HTTP_200_OK
        )

    @action(detail=False, methods=['get'], url_path='siguiente-codigo')
    def siguiente_codigo(self, request):
        """Devuelve el siguiente código correlativo para una categoría dada."""
        categoria_id = request.query_params.get('categoria_id')
        if not categoria_id:
            return Response({'error': 'Se requiere categoria_id.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            categoria = Categoria.objects.get(pk=categoria_id)
        except Categoria.DoesNotExist:
            return Response({'error': 'Categoría no encontrada.'}, status=status.HTTP_404_NOT_FOUND)

        import re
        prefijo   = categoria.prefijo
        patron    = re.compile(rf'^{re.escape(prefijo)}-(\d+)$')
        numeros   = [
            int(m.group(1))
            for p in Producto.objects.filter(codigo__startswith=f'{prefijo}-')
            for m in [patron.match(p.codigo)] if m
        ]
        siguiente = (max(numeros) + 1) if numeros else 1
        codigo    = f'{prefijo}-{siguiente:03d}'
        while Producto.objects.filter(codigo=codigo).exists():
            siguiente += 1
            codigo     = f'{prefijo}-{siguiente:03d}'

        return Response({'codigo': codigo, 'prefijo': prefijo})

    @action(detail=True, methods=['get'], url_path='kardex')
    def kardex(self, request, pk=None):
        """
        Retorna el Kardex completo de un producto.
        Filtros opcionales: ?fecha_inicio=YYYY-MM-DD&fecha_fin=YYYY-MM-DD
        """
        producto     = self.get_object()
        fecha_inicio = request.query_params.get('fecha_inicio')
        fecha_fin    = request.query_params.get('fecha_fin')

        detalles = DetalleMovimiento.objects.filter(
            producto=producto
        ).select_related(
            'movimiento', 'movimiento__usuario', 'proveedor'
        ).order_by('movimiento__fecha', 'id')

        if fecha_inicio:
            detalles = detalles.filter(movimiento__fecha__gte=fecha_inicio)
        if fecha_fin:
            detalles = detalles.filter(movimiento__fecha__lte=fecha_fin)

        serializer = KardexLineaSerializer(detalles, many=True)
        return Response({
            'producto': {
                'id':             producto.id,
                'codigo':         producto.codigo,
                'nombre':         producto.nombre,
                'unidad_medida':  producto.unidad_medida,
                'stock_actual':   producto.stock_actual,
                'costo_promedio': producto.costo_promedio,
                'valorizacion':   producto.valorizacion,
            },
            'kardex': serializer.data
        })


# ─────────────────────────────────────────────
# MOVIMIENTOS DE INVENTARIO
# ─────────────────────────────────────────────
class MovimientoInventarioViewSet(viewsets.ModelViewSet):
    queryset = MovimientoInventario.objects.select_related(
        'usuario'
    ).prefetch_related(
        'detalles__producto', 'detalles__proveedor'
    ).order_by('-created_at')
    permission_classes = [IsAuthenticated]
    filter_backends    = [filters.SearchFilter, filters.OrderingFilter]
    search_fields      = ['numero_documento', 'usuario__nombre_completo']
    ordering_fields    = ['fecha', 'created_at']
    pagination_class   = InventarioPagination

    def get_serializer_class(self):
        if self.action == 'create':
            return MovimientoInventarioCreateSerializer
        return MovimientoInventarioSerializer

    def get_queryset(self):
        qs   = super().get_queryset()
        tipo = self.request.query_params.get('tipo')
        fi   = self.request.query_params.get('fecha_inicio')
        ff   = self.request.query_params.get('fecha_fin')

        if tipo:
            qs = qs.filter(tipo=tipo)
        if fi:
            qs = qs.filter(fecha__gte=fi)
        if ff:
            qs = qs.filter(fecha__lte=ff)
        return qs

    def perform_create(self, serializer):
        movimiento = serializer.save()
        from .models import AuditLog
        productos = ', '.join(d.producto.nombre for d in movimiento.detalles.all())
        AuditLog.objects.create(
            usuario     = self.request.user,
            accion      = 'MOVIMIENTO',
            descripcion = f'{movimiento.get_tipo_display()} {movimiento.numero_documento}: {productos}',
            ip_address  = _get_ip(self.request),
            extra       = {
                'tipo':             movimiento.tipo,
                'numero_documento': movimiento.numero_documento,
                'fecha':            str(movimiento.fecha),
            }
        )

    def update(self, request, *args, **kwargs):
        return Response(
            {'error': 'Los movimientos de inventario no pueden editarse una vez registrados.'},
            status=status.HTTP_405_METHOD_NOT_ALLOWED
        )

    def destroy(self, request, *args, **kwargs):
        return Response(
            {'error': 'Los movimientos de inventario no pueden eliminarse.'},
            status=status.HTTP_405_METHOD_NOT_ALLOWED
        )

    @action(detail=False, methods=['get'], url_path='resumen')
    def resumen(self, request):
        """Resumen de movimientos: total por tipo en un rango de fechas."""
        fi = request.query_params.get('fecha_inicio')
        ff = request.query_params.get('fecha_fin')
        qs = self.get_queryset()

        if fi:
            qs = qs.filter(fecha__gte=fi)
        if ff:
            qs = qs.filter(fecha__lte=ff)

        return Response({
            'total_entradas': qs.filter(tipo='ENTRADA').count(),
            'total_salidas':  qs.filter(tipo='SALIDA').count(),
            'total_ajustes':  qs.filter(tipo='AJUSTE').count(),
            'total':          qs.count(),
        })


# ─────────────────────────────────────────────
# HELPER: IP del cliente
# ─────────────────────────────────────────────
def _get_ip(request):
    xff = request.META.get('HTTP_X_FORWARDED_FOR')
    return xff.split(',')[0].strip() if xff else request.META.get('REMOTE_ADDR', '')


# ─────────────────────────────────────────────
# HELPERS PDF
# ─────────────────────────────────────────────
NAVY  = colors.HexColor('#1A2E4A')
BLUE  = colors.HexColor('#2E75B6')
LIGHT = colors.HexColor('#EBF3FB')
GRAY  = colors.HexColor('#F8FAFC')
RED   = colors.HexColor('#DC2626')
ROSE  = colors.HexColor('#FEF2F2')
GOLD  = colors.HexColor('#D97706')
GREEN = colors.HexColor('#059669')
LGRAY = colors.HexColor('#E5E7EB')
DGRAY = colors.HexColor('#6B7280')


def _footer_pdf(canvas, doc, usuario):
    """Pie de página con línea, datos del usuario y número de página."""
    canvas.saveState()
    w, _ = doc.pagesize
    y    = 0.85 * cm
    canvas.setStrokeColor(LGRAY)
    canvas.setLineWidth(0.4)
    canvas.line(1.5 * cm, y + 0.35 * cm, w - 1.5 * cm, y + 0.35 * cm)
    canvas.setFont('Helvetica', 6.5)
    canvas.setFillColor(DGRAY)
    canvas.drawString(
        1.5 * cm, y,
        f'BRIAMI ASOCIADOS S.A.C.  |  Generado: {datetime.now().strftime("%d/%m/%Y %H:%M")}  |  Usuario: {usuario}'
    )
    canvas.drawRightString(w - 1.5 * cm, y, f'Página {doc.page}')
    canvas.restoreState()


def _encabezado_pdf(titulo, subtitulo):
    """Banda superior del reporte: logo + nombre empresa + título del reporte."""
    try:
        logo = RLImage(LOGO_PATH, width=1.6*cm, height=1.6*cm)
    except Exception:
        logo = Paragraph('', ParagraphStyle('x'))

    p_emp = ParagraphStyle('emp', fontSize=13, fontName='Helvetica-Bold',
                           textColor=colors.white, leading=16)
    p_sub = ParagraphStyle('sub_hdr', fontSize=8, fontName='Helvetica',
                           textColor=colors.HexColor('#BFD9F2'), leading=11)
    p_rpt = ParagraphStyle('rpt', fontSize=11, fontName='Helvetica-Bold',
                           textColor=colors.white, alignment=TA_RIGHT, leading=14)

    data  = [[
        logo,
        [Paragraph('BRIAMI ASOCIADOS S.A.C.', p_emp),
         Paragraph('Ferretería y Constructora  |  Arequipa, Perú', p_sub)],
        Paragraph(titulo, p_rpt),
    ]]
    tabla = Table(data, colWidths=[1.9*cm, None, 7*cm])
    tabla.setStyle(TableStyle([
        ('BACKGROUND',    (0, 0), (-1, -1), NAVY),
        ('VALIGN',        (0, 0), (-1, -1), 'MIDDLE'),
        ('LEFTPADDING',   (0, 0), (0,  -1),  6),
        ('LEFTPADDING',   (1, 0), (1,  -1),  8),
        ('RIGHTPADDING',  (-1, 0), (-1, -1), 12),
        ('TOPPADDING',    (0, 0), (-1, -1),  8),
        ('BOTTOMPADDING', (0, 0), (-1, -1),  8),
        # Línea dorada inferior
        ('LINEBELOW',     (0, 0), (-1, -1),  2, colors.HexColor('#D97706')),
    ]))
    p_meta = ParagraphStyle('meta', fontSize=7.5, fontName='Helvetica',
                            textColor=DGRAY, spaceAfter=8, spaceBefore=4)
    return [tabla, Paragraph(subtitulo, p_meta)]


def _kpi_strip(items):
    """
    Franja de métricas resumen.
    items = [(label, valor, color_valor), ...]
    """
    lbl_s  = ParagraphStyle('lbl', fontSize=7,  fontName='Helvetica',     textColor=DGRAY, alignment=TA_CENTER)
    val_s  = ParagraphStyle('val', fontSize=16, fontName='Helvetica-Bold', textColor=NAVY,  alignment=TA_CENTER)

    hdrs = [Paragraph(i[0], lbl_s)  for i in items]
    vals = [Paragraph(f'<font color="{i[2]}">{i[1]}</font>', val_s) for i in items]

    tabla = Table([hdrs, vals])
    tabla.setStyle(TableStyle([
        ('BACKGROUND',    (0, 0), (-1, -1), GRAY),
        ('BOX',           (0, 0), (-1, -1), 0.5, LGRAY),
        ('INNERGRID',     (0, 0), (-1, -1), 0.5, LGRAY),
        ('TOPPADDING',    (0, 0), (-1, -1), 7),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
        ('ALIGN',         (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN',        (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    return [tabla, Spacer(1, 0.35 * cm)]


def _estilo_tabla_base():
    return TableStyle([
        ('BACKGROUND',    (0, 0),  (-1, 0),  NAVY),
        ('TEXTCOLOR',     (0, 0),  (-1, 0),  colors.white),
        ('FONTNAME',      (0, 0),  (-1, 0),  'Helvetica-Bold'),
        ('FONTSIZE',      (0, 0),  (-1, 0),  8),
        ('ALIGN',         (0, 0),  (-1, -1), 'CENTER'),
        ('FONTNAME',      (0, 1),  (-1, -1), 'Helvetica'),
        ('FONTSIZE',      (0, 1),  (-1, -1), 7.5),
        ('GRID',          (0, 0),  (-1, -1), 0.25, LGRAY),
        ('VALIGN',        (0, 0),  (-1, -1), 'MIDDLE'),
        ('TOPPADDING',    (0, 0),  (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0),  (-1, -1), 5),
        ('ROWBACKGROUNDS',(0, 1),  (-1, -1), [LIGHT, colors.white]),
    ])


# ─────────────────────────────────────────────
# EXPORTAR STOCK A PDF
# ─────────────────────────────────────────────
class ExportarStockPDFView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.db.models import Q
        cat_id   = request.query_params.get('categoria_id')
        busqueda = request.query_params.get('busqueda', '').strip()

        bajo_min = request.query_params.get('bajo_minimo') == 'true'
        qs = Producto.objects.filter(activo=True).select_related('categoria')
        if cat_id:
            qs = qs.filter(categoria_id=cat_id)
        if busqueda:
            qs = qs.filter(Q(nombre__icontains=busqueda) | Q(codigo__icontains=busqueda))
        if bajo_min:
            qs = qs.filter(stock_actual__lte=F('stock_minimo'))
        lista     = list(qs.order_by('categoria__nombre', 'nombre'))
        usuario   = request.user.nombre_completo
        val_total = sum(float(p.stock_actual) * float(p.costo_promedio) for p in lista)
        bajo_cnt  = sum(1 for p in lista if p.bajo_minimo)

        # Subtítulo con filtros aplicados
        filtros = []
        if cat_id:
            try:
                filtros.append(f'Categoría: {Categoria.objects.get(pk=cat_id).nombre}')
            except Categoria.DoesNotExist:
                pass
        if busqueda:
            filtros.append(f'Búsqueda: "{busqueda}"')
        subtitulo_filtro = '  |  '.join(filtros) if filtros else 'Todos los productos'

        fname = f'stock_{Categoria.objects.get(pk=cat_id).prefijo.lower()}.pdf' if cat_id else 'stock_actual.pdf'
        response = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="{fname}"'
        doc = SimpleDocTemplate(
            response, pagesize=landscape(A4),
            leftMargin=1.5*cm, rightMargin=1.5*cm,
            topMargin=1.5*cm, bottomMargin=1.8*cm
        )
        footer_fn = lambda c, d: _footer_pdf(c, d, usuario)

        pstyle = lambda name, **kw: ParagraphStyle(name, **kw)
        p_nom  = pstyle('n',  fontSize=7.5, fontName='Helvetica', leading=9)
        p_cat  = pstyle('c',  fontSize=7,   fontName='Helvetica-Bold', textColor=BLUE, leftIndent=3)
        p_ok   = pstyle('ok', fontSize=7,   fontName='Helvetica', textColor=GREEN, alignment=TA_CENTER)
        p_baj  = pstyle('bj', fontSize=7,   fontName='Helvetica-Bold', textColor=RED, alignment=TA_CENTER)
        p_tot  = pstyle('tt', fontSize=8,   fontName='Helvetica-Bold', textColor=GOLD, alignment=TA_CENTER)

        elementos = []
        elementos += _encabezado_pdf(
            'REPORTE DE STOCK ACTUAL',
            f'{subtitulo_filtro}  |  {datetime.now().strftime("%d/%m/%Y %H:%M")}  |  {len(lista)} productos'
        )
        elementos += _kpi_strip([
            ('TOTAL PRODUCTOS',    str(len(lista)),               '#1A2E4A'),
            ('BAJO STOCK MINIMO',  str(bajo_cnt),                 '#DC2626'),
            ('VALORIZACION TOTAL', f'S/ {val_total:,.2f}',        '#D97706'),
            ('CATEGORIAS',         str(len(set(p.categoria.nombre for p in lista))), '#059669'),
        ])

        # Construir filas rastreando índice para aplicar estilos por fila
        cabecera  = [['Cod.', 'Producto', 'Categoria', 'Und.',
                       'Stock\nActual', 'Stock\nMin.', 'Costo\nProm.',
                       'Valorizacion', 'Estado']]
        filas     = []
        # cmd_extra: [(comando, (c0,r0), (c1,r1), *args)]
        cmd_extra = []
        cat_prev  = None
        ri        = 1   # 1 = primera fila de datos (0 es cabecera)
        alt       = 0   # contador para alternar color

        for p in lista:
            valor = float(p.stock_actual) * float(p.costo_promedio)

            if p.categoria.nombre != cat_prev:
                cat_prev = p.categoria.nombre
                filas.append([Paragraph(p.categoria.nombre.upper(), p_cat),
                               '', '', '', '', '', '', '', ''])
                cmd_extra += [
                    ('SPAN',          (0, ri), (-1, ri)),
                    ('BACKGROUND',    (0, ri), (-1, ri), colors.HexColor('#EFF6FF')),
                    ('TOPPADDING',    (0, ri), (-1, ri), 3),
                    ('BOTTOMPADDING', (0, ri), (-1, ri), 3),
                    ('LINEBELOW',     (0, ri), (-1, ri), 0.5, BLUE),
                ]
                ri += 1

            bg = ROSE if p.bajo_minimo else (LIGHT if alt % 2 == 0 else colors.white)
            cmd_extra.append(('BACKGROUND', (0, ri), (-1, ri), bg))
            alt += 1

            filas.append([
                p.codigo,
                Paragraph(p.nombre, p_nom),
                p.categoria.nombre,
                p.unidad_medida,
                str(p.stock_actual),
                str(p.stock_minimo),
                f'S/ {p.costo_promedio:.2f}',
                f'S/ {valor:,.2f}',
                Paragraph('⚠ Bajo min.', p_baj) if p.bajo_minimo else Paragraph('OK', p_ok),
            ])
            ri += 1

        # Fila total
        filas.append([
            '', '', '', '', '', '',
            Paragraph('TOTAL', pstyle('tl', fontSize=8, fontName='Helvetica-Bold',
                                      textColor=colors.white, alignment=TA_RIGHT)),
            Paragraph(f'S/ {val_total:,.2f}', p_tot),
            '',
        ])
        cmd_extra += [
            ('BACKGROUND', (0, ri), (-1, ri), NAVY),
            ('TEXTCOLOR',  (0, ri), (-1, ri), colors.white),
            ('FONTNAME',   (0, ri), (-1, ri), 'Helvetica-Bold'),
        ]

        ancho_cols = [2.2*cm, 6.2*cm, 3*cm, 1.5*cm,
                       2*cm, 2*cm, 2.4*cm, 2.8*cm, 2.2*cm]
        tabla = Table(cabecera + filas, colWidths=ancho_cols, repeatRows=1)

        estilo = TableStyle([
            ('BACKGROUND',    (0, 0),  (-1, 0),  NAVY),
            ('TEXTCOLOR',     (0, 0),  (-1, 0),  colors.white),
            ('FONTNAME',      (0, 0),  (-1, 0),  'Helvetica-Bold'),
            ('FONTSIZE',      (0, 0),  (-1, 0),  8),
            ('FONTNAME',      (0, 1),  (-1, -1), 'Helvetica'),
            ('FONTSIZE',      (0, 1),  (-1, -1), 7.5),
            ('ALIGN',         (0, 0),  (-1, -1), 'CENTER'),
            ('ALIGN',         (1, 1),  (2, -1),  'LEFT'),
            ('GRID',          (0, 0),  (-1, -1), 0.25, LGRAY),
            ('VALIGN',        (0, 0),  (-1, -1), 'MIDDLE'),
            ('TOPPADDING',    (0, 0),  (-1, -1), 5),
            ('BOTTOMPADDING', (0, 0),  (-1, -1), 5),
        ])
        for cmd in cmd_extra:
            estilo.add(*cmd)

        tabla.setStyle(estilo)
        elementos.append(tabla)
        doc.build(elementos, onFirstPage=footer_fn, onLaterPages=footer_fn)
        return response


# ─────────────────────────────────────────────
# EXPORTAR STOCK A EXCEL
# ─────────────────────────────────────────────
class ExportarStockExcelView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.db.models import Q
        cat_id   = request.query_params.get('categoria_id')
        busqueda = request.query_params.get('busqueda', '').strip()
        bajo_min = request.query_params.get('bajo_minimo') == 'true'
        qs = Producto.objects.filter(activo=True).select_related('categoria')
        if cat_id:
            qs = qs.filter(categoria_id=cat_id)
        if busqueda:
            qs = qs.filter(Q(nombre__icontains=busqueda) | Q(codigo__icontains=busqueda))
        if bajo_min:
            qs = qs.filter(stock_actual__lte=F('stock_minimo'))
        productos = qs.order_by('categoria__nombre', 'nombre')
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Stock Actual"
        NAVY  = "1A2E4A"
        EVEN  = "EBF3FB"
        WHITE = "FFFFFF"
        borde = Border(
            left=Side(style='thin', color='CCCCCC'),
            right=Side(style='thin', color='CCCCCC'),
            top=Side(style='thin', color='CCCCCC'),
            bottom=Side(style='thin', color='CCCCCC'),
        )

        def hdr_cell(cell, text):
            cell.value     = text
            cell.font      = Font(name='Arial', bold=True, color='FFFFFF', size=10)
            cell.fill      = PatternFill('solid', fgColor=NAVY)
            cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
            cell.border    = borde

        ws.merge_cells('A1:I1')
        c           = ws['A1']
        c.value     = f"BRIAMI ASOCIADOS S.A.C. - Stock Actual al {datetime.now().strftime('%d/%m/%Y %H:%M')}"
        c.font      = Font(name='Arial', bold=True, size=13, color=NAVY)
        c.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[1].height = 28
        ws.row_dimensions[2].height = 4

        headers = ['Codigo', 'Producto', 'Categoria', 'Unidad', 'Stock Actual',
                   'Stock Minimo', 'Costo Promedio', 'Valorizacion', 'Estado']
        widths  = [12, 32, 16, 10, 14, 14, 16, 16, 16]
        for ci, (h, w) in enumerate(zip(headers, widths), 1):
            hdr_cell(ws.cell(row=3, column=ci), h)
            ws.column_dimensions[openpyxl.utils.get_column_letter(ci)].width = w
        ws.row_dimensions[3].height = 32

        valorizacion_total = 0
        lista = list(productos)
        for i, p in enumerate(lista):
            r     = i + 4
            valor = float(p.stock_actual) * float(p.costo_promedio)
            valorizacion_total += valor
            bg    = EVEN if i % 2 == 0 else WHITE
            fila  = [
                p.codigo, p.nombre, p.categoria.nombre, p.unidad_medida,
                float(p.stock_actual), float(p.stock_minimo),
                float(p.costo_promedio), valor,
                'Bajo minimo' if p.bajo_minimo else 'OK',
            ]
            for ci, val in enumerate(fila, 1):
                cell           = ws.cell(row=r, column=ci, value=val)
                cell.font      = Font(name='Arial', size=9)
                cell.fill      = PatternFill('solid', fgColor=bg)
                cell.alignment = Alignment(
                    horizontal='left' if ci in [2, 3] else 'center',
                    vertical='center'
                )
                cell.border = borde
            ws.row_dimensions[r].height = 18

        tr = len(lista) + 4
        ws.merge_cells(f'A{tr}:G{tr}')
        ct           = ws[f'A{tr}']
        ct.value     = 'VALORIZACION TOTAL'
        ct.font      = Font(name='Arial', bold=True, color='FFFFFF', size=10)
        ct.fill      = PatternFill('solid', fgColor=NAVY)
        ct.alignment = Alignment(horizontal='center', vertical='center')
        cv           = ws.cell(row=tr, column=8, value=valorizacion_total)
        cv.font      = Font(name='Arial', bold=True, color='FFFFFF', size=10)
        cv.fill      = PatternFill('solid', fgColor=NAVY)
        cv.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[tr].height = 20
        ws.freeze_panes = 'A4'

        response = HttpResponse(
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = 'attachment; filename="stock_actual.xlsx"'
        wb.save(response)
        return response


# ─────────────────────────────────────────────
# EXPORTAR KARDEX A PDF
# ─────────────────────────────────────────────
class ExportarKardexPDFView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        producto  = get_object_or_404(Producto, pk=pk)
        fi        = request.query_params.get('fecha_inicio')
        ff        = request.query_params.get('fecha_fin')
        usuario   = request.user.nombre_completo

        qs = DetalleMovimiento.objects.filter(producto=producto)\
            .select_related('movimiento', 'movimiento__usuario', 'proveedor')\
            .order_by('movimiento__fecha', 'id')
        if fi: qs = qs.filter(movimiento__fecha__gte=fi)
        if ff: qs = qs.filter(movimiento__fecha__lte=ff)
        detalles  = list(qs)

        response  = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="kardex_{producto.codigo}.pdf"'
        doc = SimpleDocTemplate(
            response, pagesize=landscape(A4),
            leftMargin=1.5*cm, rightMargin=1.5*cm,
            topMargin=1.5*cm, bottomMargin=1.8*cm
        )
        footer_fn = lambda c, d: _footer_pdf(c, d, usuario)

        # Subtítulo
        rango = ''
        if fi or ff:
            rango = f'  |  Período: {fi or "inicio"} al {ff or "hoy"}'
        subtitulo = f'{producto.nombre} ({producto.codigo})  |  {producto.unidad_medida}{rango}'

        elementos = []
        elementos += _encabezado_pdf(f'KARDEX — {producto.codigo}', subtitulo)

        # KPIs del producto
        val = float(producto.stock_actual) * float(producto.costo_promedio)
        elementos += _kpi_strip([
            ('STOCK ACTUAL',       f'{producto.stock_actual} {producto.unidad_medida}', '#1A2E4A'),
            ('COSTO PROM. POND.',  f'S/ {producto.costo_promedio:.4f}',                '#2E75B6'),
            ('VALORIZACION',       f'S/ {val:,.2f}',                                   '#D97706'),
            ('MOVIMIENTOS',        str(len(detalles)),                                  '#059669'),
        ])

        # Colores por tipo
        BG_ENT = colors.HexColor('#F0FDF4')   # verde claro
        BG_SAL = colors.HexColor('#FEF2F2')   # rojo claro
        BG_AJU = colors.HexColor('#FFFBEB')   # ámbar claro

        p7c = ParagraphStyle('p7c', fontSize=7, fontName='Helvetica', alignment=TA_CENTER)
        p7  = ParagraphStyle('p7',  fontSize=7, fontName='Helvetica')
        p7r = ParagraphStyle('p7r', fontSize=7, fontName='Helvetica', alignment=TA_RIGHT)

        cabecera = [['Fecha', 'Tipo', 'N° Documento', 'Proveedor / Usuario',
                     'Cantidad', 'P. Unit.', 'Costo Prom.', 'Saldo Ant.', 'Saldo', 'Valorización']]
        filas    = []
        cmd      = []
        ri       = 1   # índice de fila en la tabla (0 = cabecera)

        total_ent = total_sal = 0.0

        for d in detalles:
            tipo      = d.movimiento.tipo
            prov_usu  = d.proveedor.nombre if d.proveedor else d.movimiento.usuario.nombre_completo
            val_mov   = float(d.cantidad) * float(d.precio_unitario)
            if tipo == 'ENTRADA': total_ent += float(d.cantidad)
            elif tipo == 'SALIDA': total_sal += float(d.cantidad)

            tipo_lbl  = {'ENTRADA': 'Entrada', 'SALIDA': 'Salida', 'AJUSTE': 'Ajuste'}.get(tipo, tipo)
            tipo_col  = {'ENTRADA': '#059669',  'SALIDA': '#DC2626', 'AJUSTE': '#D97706'}.get(tipo, '#374151')
            bg        = BG_ENT if tipo == 'ENTRADA' else BG_SAL if tipo == 'SALIDA' else BG_AJU

            cmd.append(('BACKGROUND', (0, ri), (-1, ri), bg))

            filas.append([
                str(d.movimiento.fecha),
                Paragraph(f'<font color="{tipo_col}"><b>{tipo_lbl}</b></font>', p7c),
                Paragraph(d.movimiento.numero_documento or '—', p7c),
                Paragraph(prov_usu, p7),
                Paragraph(str(d.cantidad), p7c),
                Paragraph(f'S/ {d.precio_unitario:.2f}', p7c),
                Paragraph(f'S/ {d.costo_promedio_nuevo:.4f}', p7c),
                Paragraph(str(d.saldo_anterior), p7c),
                Paragraph(f'<b>{d.saldo_posterior}</b>', p7c),
                Paragraph(f'S/ {val_mov:,.2f}', p7r),
            ])
            ri += 1

        # Fila de resumen
        filas.append([
            '', '',
            Paragraph('<b>RESUMEN</b>', ParagraphStyle('rs', fontSize=7, fontName='Helvetica-Bold',
                                                        textColor=colors.white, alignment=TA_CENTER)),
            Paragraph(f'Entradas: {total_ent:.2f}  |  Salidas: {total_sal:.2f}',
                      ParagraphStyle('rs2', fontSize=7, fontName='Helvetica', textColor=colors.white)),
            '', '',
            Paragraph('SALDO FINAL', ParagraphStyle('sf', fontSize=7, fontName='Helvetica-Bold',
                                                     textColor=colors.white, alignment=TA_CENTER)),
            '',
            Paragraph(f'<b>{producto.stock_actual}</b>',
                      ParagraphStyle('sv', fontSize=8, fontName='Helvetica-Bold',
                                     textColor=colors.HexColor('#FCD34D'), alignment=TA_CENTER)),
            '',
        ])
        cmd += [
            ('BACKGROUND', (0, ri), (-1, ri), NAVY),
            ('SPAN',       (2, ri), (3, ri)),
            ('SPAN',       (6, ri), (7, ri)),
        ]

        ancho_cols = [2.1*cm, 1.8*cm, 3.2*cm, 4.2*cm,
                      1.8*cm, 2*cm, 2.6*cm, 2.2*cm, 2*cm, 2.4*cm]
        tabla = Table(cabecera + filas, colWidths=ancho_cols, repeatRows=1)
        estilo = TableStyle([
            ('BACKGROUND',    (0, 0),  (-1, 0),  NAVY),
            ('TEXTCOLOR',     (0, 0),  (-1, 0),  colors.white),
            ('FONTNAME',      (0, 0),  (-1, 0),  'Helvetica-Bold'),
            ('FONTSIZE',      (0, 0),  (-1, 0),  8),
            ('FONTNAME',      (0, 1),  (-1, -1), 'Helvetica'),
            ('FONTSIZE',      (0, 1),  (-1, -1), 7.5),
            ('ALIGN',         (0, 0),  (-1, -1), 'CENTER'),
            ('ALIGN',         (3, 1),  (3, -1),  'LEFT'),
            ('GRID',          (0, 0),  (-1, -1), 0.25, LGRAY),
            ('VALIGN',        (0, 0),  (-1, -1), 'MIDDLE'),
            ('TOPPADDING',    (0, 0),  (-1, -1), 5),
            ('BOTTOMPADDING', (0, 0),  (-1, -1), 5),
            ('LINEBELOW',     (0, 0),  (-1, 0),  1, colors.HexColor('#D97706')),
        ])
        for c in cmd:
            estilo.add(*c)
        tabla.setStyle(estilo)

        elementos.append(tabla)
        doc.build(elementos, onFirstPage=footer_fn, onLaterPages=footer_fn)
        return response


# ─────────────────────────────────────────────
# EXPORTAR KARDEX A EXCEL
# ─────────────────────────────────────────────
class ExportarKardexExcelView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        producto = get_object_or_404(Producto, pk=pk)
        fi       = request.query_params.get('fecha_inicio')
        ff       = request.query_params.get('fecha_fin')
        usuario  = request.user.nombre_completo

        qs = DetalleMovimiento.objects.filter(producto=producto)\
            .select_related('movimiento', 'movimiento__usuario', 'proveedor')\
            .order_by('movimiento__fecha', 'id')
        if fi: qs = qs.filter(movimiento__fecha__gte=fi)
        if ff: qs = qs.filter(movimiento__fecha__lte=ff)
        detalles = list(qs)

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = f"Kardex {producto.codigo}"

        NAVY_HEX = "1A2E4A"
        BLUE_HEX = "2E75B6"
        GOLD_HEX = "D97706"
        ENT_BG   = "F0FDF4"
        SAL_BG   = "FEF2F2"
        AJU_BG   = "FFFBEB"
        WHITE    = "FFFFFF"
        LGRAY_HEX= "E5E7EB"

        borde = Border(
            left=Side(style='thin', color=LGRAY_HEX),
            right=Side(style='thin', color=LGRAY_HEX),
            top=Side(style='thin', color=LGRAY_HEX),
            bottom=Side(style='thin', color=LGRAY_HEX),
        )

        def hdr(cell, text, bg=NAVY_HEX, fc='FFFFFF', bold=True, sz=10, wrap=True):
            cell.value     = text
            cell.font      = Font(name='Arial', bold=bold, color=fc, size=sz)
            cell.fill      = PatternFill('solid', fgColor=bg)
            cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=wrap)
            cell.border    = borde

        def dat(cell, value, bg=WHITE, bold=False, color='000000', align='center', sz=9):
            cell.value     = value
            cell.font      = Font(name='Arial', bold=bold, color=color, size=sz)
            cell.fill      = PatternFill('solid', fgColor=bg)
            cell.alignment = Alignment(horizontal=align, vertical='center')
            cell.border    = borde

        # ── Fila 1: título empresa ──
        ws.merge_cells('A1:J1')
        c       = ws['A1']
        c.value = 'BRIAMI ASOCIADOS S.A.C.  —  Ferretería y Constructora  |  Arequipa, Perú'
        c.font  = Font(name='Arial', bold=True, size=11, color='FFFFFF')
        c.fill  = PatternFill('solid', fgColor=NAVY_HEX)
        c.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[1].height = 22

        # ── Fila 2: título reporte ──
        ws.merge_cells('A2:J2')
        c2       = ws['A2']
        c2.value = f'KARDEX — {producto.nombre}  ({producto.codigo})'
        c2.font  = Font(name='Arial', bold=True, size=13, color=NAVY_HEX)
        c2.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[2].height = 26

        # ── Fila 3: metadatos ──
        rango = f'Período: {fi or "inicio"} al {ff or "hoy"}' if (fi or ff) else 'Historial completo'
        ws.merge_cells('A3:J3')
        c3       = ws['A3']
        c3.value = f'Generado: {datetime.now().strftime("%d/%m/%Y %H:%M")}  |  Usuario: {usuario}  |  {rango}'
        c3.font  = Font(name='Arial', size=8, color='6B7280', italic=True)
        c3.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[3].height = 16

        # ── Fila 4: KPIs del producto ──
        kpis = [
            ('Stock Actual',     f'{producto.stock_actual} {producto.unidad_medida}', NAVY_HEX),
            ('Costo Prom. Pond.',f'S/ {producto.costo_promedio:.4f}',               BLUE_HEX),
            ('Valorización',     f'S/ {float(producto.stock_actual)*float(producto.costo_promedio):,.2f}', GOLD_HEX),
            ('Movimientos',      str(len(detalles)),                                 '059669'),
            ('',                 '',                                                  NAVY_HEX),
        ]
        # 4a: etiquetas
        for ci, (lbl, _, _c) in enumerate(kpis, 1):
            col2 = ci * 2 - 1
            ws.merge_cells(start_row=4, start_column=col2, end_row=4, end_column=col2 + 1)
            cell = ws.cell(row=4, column=col2)
            cell.value = lbl
            cell.font  = Font(name='Arial', size=7, color='9CA3AF', bold=False)
            cell.fill  = PatternFill('solid', fgColor='F8FAFC')
            cell.alignment = Alignment(horizontal='center', vertical='center')
        # 4b: valores
        for ci, (_, val, color) in enumerate(kpis, 1):
            col2 = ci * 2 - 1
            ws.merge_cells(start_row=5, start_column=col2, end_row=5, end_column=col2 + 1)
            cell = ws.cell(row=5, column=col2)
            cell.value = val
            cell.font  = Font(name='Arial', bold=True, size=11, color=color)
            cell.fill  = PatternFill('solid', fgColor='F8FAFC')
            cell.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[4].height = 14
        ws.row_dimensions[5].height = 20
        ws.row_dimensions[6].height = 4   # separador

        # ── Fila 7: cabecera de columnas ──
        headers = ['Fecha', 'Tipo', 'N° Documento', 'Proveedor / Usuario',
                   'Cantidad', 'P. Unitario', 'Costo Prom.', 'Saldo Ant.', 'Saldo', 'Valorización']
        widths  = [14, 12, 18, 26, 12, 14, 16, 14, 12, 16]
        for ci, (h, w) in enumerate(zip(headers, widths), 1):
            hdr(ws.cell(row=7, column=ci), h)
            ws.column_dimensions[openpyxl.utils.get_column_letter(ci)].width = w
        ws.row_dimensions[7].height = 30

        # ── Filas de datos ──
        tipo_bg  = {'ENTRADA': ENT_BG, 'SALIDA': SAL_BG, 'AJUSTE': AJU_BG}
        tipo_col = {'ENTRADA': '059669','SALIDA': 'DC2626','AJUSTE': 'D97706'}
        total_ent = total_sal = 0.0

        for i, d in enumerate(detalles):
            r    = i + 8
            tipo = d.movimiento.tipo
            bg   = tipo_bg.get(tipo, WHITE)
            fc   = tipo_col.get(tipo, '374151')
            prov = d.proveedor.nombre if d.proveedor else d.movimiento.usuario.nombre_completo
            val_mov = float(d.cantidad) * float(d.precio_unitario)
            if tipo == 'ENTRADA': total_ent += float(d.cantidad)
            elif tipo == 'SALIDA': total_sal += float(d.cantidad)

            fila = [
                (str(d.movimiento.fecha),              'center', '374151', False),
                (d.movimiento.get_tipo_display(),      'center', fc,       True),
                (d.movimiento.numero_documento or '—', 'center', NAVY_HEX, True),
                (prov,                                  'left',  '374151', False),
                (float(d.cantidad),                    'center', '374151', False),
                (float(d.precio_unitario),             'center', '374151', False),
                (float(d.costo_promedio_nuevo),        'center', BLUE_HEX, False),
                (float(d.saldo_anterior),              'center', '6B7280', False),
                (float(d.saldo_posterior),             'center', NAVY_HEX, True),
                (val_mov,                              'right',  GOLD_HEX, False),
            ]
            for ci, (val, align, color, bold) in enumerate(fila, 1):
                dat(ws.cell(row=r, column=ci), val, bg=bg,
                    bold=bold, color=color, align=align)
            ws.row_dimensions[r].height = 18

        # ── Fila de totales ──
        tr = len(detalles) + 8
        ws.merge_cells(f'A{tr}:C{tr}')
        ct = ws[f'A{tr}']
        ct.value = 'RESUMEN FINAL'
        ct.font  = Font(name='Arial', bold=True, color='FFFFFF', size=9)
        ct.fill  = PatternFill('solid', fgColor=NAVY_HEX)
        ct.alignment = Alignment(horizontal='center', vertical='center')

        ws.merge_cells(f'D{tr}:F{tr}')
        cm2 = ws[f'D{tr}']
        cm2.value = f'Entradas: {total_ent:.2f}  |  Salidas: {total_sal:.2f}'
        cm2.font  = Font(name='Arial', size=9, color='FFFFFF')
        cm2.fill  = PatternFill('solid', fgColor=NAVY_HEX)
        cm2.alignment = Alignment(horizontal='center', vertical='center')

        ws.merge_cells(f'G{tr}:H{tr}')
        cs = ws[f'G{tr}']
        cs.value = 'SALDO FINAL'
        cs.font  = Font(name='Arial', bold=True, color='FFFFFF', size=9)
        cs.fill  = PatternFill('solid', fgColor=NAVY_HEX)
        cs.alignment = Alignment(horizontal='center', vertical='center')

        ws.merge_cells(f'I{tr}:J{tr}')
        cv = ws[f'I{tr}']
        cv.value = float(producto.stock_actual)
        cv.font  = Font(name='Arial', bold=True, color='FCD34D', size=11)
        cv.fill  = PatternFill('solid', fgColor=NAVY_HEX)
        cv.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[tr].height = 22

        ws.freeze_panes = 'A8'

        response = HttpResponse(
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = f'attachment; filename="kardex_{producto.codigo}.xlsx"'
        wb.save(response)
        return response


# ─────────────────────────────────────────────
# EXPORTAR MOVIMIENTOS A PDF
# ─────────────────────────────────────────────
class ExportarMovimientosPDFView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = MovimientoInventario.objects.select_related('usuario').prefetch_related(
            'detalles__producto'
        ).order_by('-fecha', '-created_at')

        tipo = request.query_params.get('tipo')
        fi   = request.query_params.get('fecha_inicio')
        ff   = request.query_params.get('fecha_fin')
        if tipo: qs = qs.filter(tipo=tipo)
        if fi:   qs = qs.filter(fecha__gte=fi)
        if ff:   qs = qs.filter(fecha__lte=ff)

        response = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = 'attachment; filename="movimientos.pdf"'

        usuario  = request.user.nombre_completo
        doc = SimpleDocTemplate(
            response, pagesize=landscape(A4),
            leftMargin=1.5*cm, rightMargin=1.5*cm,
            topMargin=1.5*cm, bottomMargin=1.8*cm
        )
        footer_fn = lambda c, d: _footer_pdf(c, d, usuario)
        subtitulo_hdr = 'Historial de Movimientos'
        if fi or ff:
            subtitulo_hdr += f' — {fi or "..."} al {ff or "..."}'
        elementos = []
        elementos += _encabezado_pdf('HISTORIAL DE MOVIMIENTOS', subtitulo_hdr)
        elementos += _kpi_strip([
            ('TIPO DE FILTRO', tipo or 'Todos', '#1A2E4A'),
            ('DESDE',  fi  or '—', '#2E75B6'),
            ('HASTA',  ff  or '—', '#2E75B6'),
            ('FECHA GENERACION', datetime.now().strftime('%d/%m/%Y'), '#059669'),
        ])

        conteos = {'ENTRADA': 0, 'SALIDA': 0, 'AJUSTE': 0}
        data = [['Fecha', 'Tipo', 'N° Documento', 'Usuario', 'Productos', 'Observaciones']]
        for m in qs:
            conteos[m.tipo] = conteos.get(m.tipo, 0) + 1
            productos_str = ', '.join(
                f"{d.producto.nombre} ({d.cantidad})"
                for d in m.detalles.all()
            )
            data.append([
                str(m.fecha),
                m.get_tipo_display(),
                m.numero_documento or '—',
                m.usuario.nombre_completo,
                productos_str or '—',
                m.observaciones or '—',
            ])
        data.append([
            '', '',
            f"ENTRADAS: {conteos['ENTRADA']}",
            f"SALIDAS: {conteos['SALIDA']}",
            f"AJUSTES: {conteos['AJUSTE']}",
            f"TOTAL: {sum(conteos.values())}",
        ])

        p_prod = ParagraphStyle('pr', fontSize=7, fontName='Helvetica', leading=9)
        for row in data[1:-1]:
            if isinstance(row[4], str):
                row[4] = Paragraph(row[4], p_prod)

        tabla = Table(data, repeatRows=1, colWidths=[2.2*cm, 2*cm, 3.5*cm, 4*cm, 8*cm, 4.5*cm])
        estilo_mov = _estilo_tabla_base()
        estilo_mov.add('ALIGN',      (0, 1),  (2, -1), 'CENTER')
        estilo_mov.add('ALIGN',      (3, 1),  (5, -2), 'LEFT')
        estilo_mov.add('BACKGROUND', (0, -1), (-1, -1), NAVY)
        estilo_mov.add('TEXTCOLOR',  (0, -1), (-1, -1), colors.white)
        estilo_mov.add('FONTNAME',   (0, -1), (-1, -1), 'Helvetica-Bold')
        tabla.setStyle(estilo_mov)

        elementos.append(tabla)
        doc.build(elementos, onFirstPage=footer_fn, onLaterPages=footer_fn)
        return response


# ─────────────────────────────────────────────
# EXPORTAR MOVIMIENTOS A EXCEL
# ─────────────────────────────────────────────
class ExportarMovimientosExcelView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = MovimientoInventario.objects.select_related('usuario').prefetch_related(
            'detalles__producto'
        ).order_by('-fecha', '-created_at')

        tipo = request.query_params.get('tipo')
        fi   = request.query_params.get('fecha_inicio')
        ff   = request.query_params.get('fecha_fin')
        if tipo: qs = qs.filter(tipo=tipo)
        if fi:   qs = qs.filter(fecha__gte=fi)
        if ff:   qs = qs.filter(fecha__lte=ff)

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Movimientos"
        NAVY  = "1A2E4A"
        EVEN  = "EBF3FB"
        WHITE = "FFFFFF"
        borde = Border(
            left=Side(style='thin', color='CCCCCC'),
            right=Side(style='thin', color='CCCCCC'),
            top=Side(style='thin', color='CCCCCC'),
            bottom=Side(style='thin', color='CCCCCC'),
        )

        def hdr_cell(cell, text):
            cell.value     = text
            cell.font      = Font(name='Arial', bold=True, color='FFFFFF', size=10)
            cell.fill      = PatternFill('solid', fgColor=NAVY)
            cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
            cell.border    = borde

        titulo = "BRIAMI ASOCIADOS S.A.C. - Historial de Movimientos"
        if fi or ff:
            titulo += f" ({fi or '...'} al {ff or '...'})"
        titulo += f" — {datetime.now().strftime('%d/%m/%Y %H:%M')}"

        ws.merge_cells('A1:F1')
        c           = ws['A1']
        c.value     = titulo
        c.font      = Font(name='Arial', bold=True, size=12, color=NAVY)
        c.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[1].height = 28
        ws.row_dimensions[2].height = 4

        headers = ['Fecha', 'Tipo', 'N° Documento', 'Usuario', 'Productos', 'Observaciones']
        widths  = [14, 12, 18, 22, 42, 28]
        for ci, (h, w) in enumerate(zip(headers, widths), 1):
            hdr_cell(ws.cell(row=3, column=ci), h)
            ws.column_dimensions[openpyxl.utils.get_column_letter(ci)].width = w
        ws.row_dimensions[3].height = 32

        conteos = {'ENTRADA': 0, 'SALIDA': 0, 'AJUSTE': 0}
        lista = list(qs)
        for i, m in enumerate(lista):
            conteos[m.tipo] = conteos.get(m.tipo, 0) + 1
            r    = i + 4
            bg   = EVEN if i % 2 == 0 else WHITE
            productos_str = ', '.join(
                f"{d.producto.nombre} ({d.cantidad})"
                for d in m.detalles.all()
            )
            fila = [
                str(m.fecha),
                m.get_tipo_display(),
                m.numero_documento or '—',
                m.usuario.nombre_completo,
                productos_str or '—',
                m.observaciones or '—',
            ]
            for ci, val in enumerate(fila, 1):
                cell           = ws.cell(row=r, column=ci, value=val)
                cell.font      = Font(name='Arial', size=9)
                cell.fill      = PatternFill('solid', fgColor=bg)
                cell.alignment = Alignment(
                    horizontal='left' if ci >= 3 else 'center',
                    vertical='center', wrap_text=(ci == 5)
                )
                cell.border = borde
            ws.row_dimensions[r].height = 18

        tr = len(lista) + 4
        resumen = [
            f"Entradas: {conteos['ENTRADA']}",
            f"Salidas: {conteos['SALIDA']}",
            f"Ajustes: {conteos['AJUSTE']}",
            f"Total: {sum(conteos.values())}",
        ]
        ws.merge_cells(f'A{tr}:B{tr}')
        for ci, texto in enumerate(resumen, 1):
            cell           = ws.cell(row=tr, column=ci + 1, value=texto)
            cell.font      = Font(name='Arial', bold=True, color='FFFFFF', size=10)
            cell.fill      = PatternFill('solid', fgColor=NAVY)
            cell.alignment = Alignment(horizontal='center', vertical='center')
        ct           = ws[f'A{tr}']
        ct.value     = 'RESUMEN'
        ct.font      = Font(name='Arial', bold=True, color='FFFFFF', size=10)
        ct.fill      = PatternFill('solid', fgColor=NAVY)
        ct.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[tr].height = 20
        ws.freeze_panes = 'A4'

        response = HttpResponse(
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = 'attachment; filename="movimientos.xlsx"'
        wb.save(response)
        return response


# ─────────────────────────────────────────────
# EXPORTAR DASHBOARD A PDF
# ─────────────────────────────────────────────
class ExportarDashboardPDFView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        hoy      = timezone.now().date()
        usuario  = request.user.nombre_completo
        prods_qs = Producto.objects.filter(activo=True).select_related('categoria')
        lista    = list(prods_qs.order_by('-stock_actual'))

        val_total  = sum(float(p.stock_actual) * float(p.costo_promedio) for p in lista)
        bajo_lista = [p for p in lista if p.bajo_minimo]
        top5       = sorted(lista, key=lambda p: float(p.stock_actual) * float(p.costo_promedio), reverse=True)[:5]

        mov_counts = MovimientoInventario.objects.aggregate(
            hoy      = Count(Case(When(fecha=hoy,      then=1), output_field=IntegerField())),
            entradas = Count(Case(When(tipo='ENTRADA', then=1), output_field=IntegerField())),
            salidas  = Count(Case(When(tipo='SALIDA',  then=1), output_field=IntegerField())),
            ajustes  = Count(Case(When(tipo='AJUSTE',  then=1), output_field=IntegerField())),
        )

        por_cat = list(
            prods_qs.values('categoria__nombre').annotate(
                val=Sum(ExpressionWrapper(
                    F('stock_actual') * F('costo_promedio'),
                    output_field=DecimalField(max_digits=18, decimal_places=2)
                )),
                total=Count('id'),
            ).order_by('-val')
        )

        response = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="dashboard_{hoy}.pdf"'
        doc = SimpleDocTemplate(
            response, pagesize=landscape(A4),
            leftMargin=1.5*cm, rightMargin=1.5*cm,
            topMargin=1.5*cm, bottomMargin=1.8*cm
        )
        footer_fn = lambda c, d: _footer_pdf(c, d, usuario)
        lbl7  = ParagraphStyle('l',  fontSize=7, fontName='Helvetica',      textColor=DGRAY)
        lbl7c = ParagraphStyle('lc', fontSize=7, fontName='Helvetica',      textColor=DGRAY, alignment=TA_CENTER)
        bold8 = ParagraphStyle('b',  fontSize=8, fontName='Helvetica-Bold', textColor=NAVY)

        elementos = []
        elementos += _encabezado_pdf(
            f'RESUMEN EJECUTIVO — {hoy.strftime("%d/%m/%Y")}',
            f'Estado del inventario al día de hoy  |  Generado por: {usuario}'
        )
        elementos += _kpi_strip([
            ('PRODUCTOS ACTIVOS',  str(len(lista)),               '#1A2E4A'),
            ('BAJO STOCK MINIMO',  str(len(bajo_lista)),          '#DC2626'),
            ('VALORIZACION TOTAL', f'S/ {val_total:,.0f}',        '#D97706'),
            ('MOVIMIENTOS HOY',    str(mov_counts['hoy']),        '#7C3AED'),
            ('TOTAL ENTRADAS',     str(mov_counts['entradas']),   '#059669'),
            ('TOTAL SALIDAS',      str(mov_counts['salidas']),    '#DC2626'),
        ])

        ancho_pg   = landscape(A4)[0] - 3*cm
        ancho_izq  = ancho_pg * 0.50
        ancho_der  = ancho_pg * 0.50

        # ── Izquierda: valorización por categoría ──
        cat_data = [[Paragraph('VALORIZACION POR CATEGORIA', bold8)],
                    [Paragraph('Categoría / Valorización / Productos', lbl7c)]]
        for c in por_cat[:8]:
            v = float(c['val'] or 0)
            cat_data.append([Paragraph(
                f'{c["categoria__nombre"]}  —  <b>S/ {v:,.0f}</b>'
                f'  <font color="#6B7280">({c["total"]} prods.)</font>', lbl7
            )])
        t_cat = Table(cat_data, colWidths=[ancho_izq - 0.3*cm])
        t_cat.setStyle(TableStyle([
            ('SPAN',          (0, 0), (-1, 0)),
            ('BACKGROUND',    (0, 0), (-1, 0), NAVY),
            ('TEXTCOLOR',     (0, 0), (-1, 0), colors.white),
            ('BACKGROUND',    (0, 1), (-1, 1), LIGHT),
            ('ROWBACKGROUNDS',(0, 2), (-1, -1), [colors.white, LIGHT]),
            ('GRID',          (0, 0), (-1, -1), 0.25, LGRAY),
            ('TOPPADDING',    (0, 0), (-1, -1), 5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
            ('LEFTPADDING',   (0, 0), (-1, -1), 7),
        ]))

        # ── Derecha: top 5 ──
        top_data = [[Paragraph('TOP 5 POR VALORIZACION', bold8)],
                    [Paragraph('#', lbl7c), Paragraph('Producto', lbl7c),
                     Paragraph('Stock', lbl7c), Paragraph('S/ Valor', lbl7c)]]
        for i, p in enumerate(top5, 1):
            v = float(p.stock_actual) * float(p.costo_promedio)
            top_data.append([
                Paragraph(str(i), ParagraphStyle('n', fontSize=7, fontName='Helvetica-Bold', textColor=NAVY, alignment=TA_CENTER)),
                Paragraph(p.nombre, lbl7),
                Paragraph(f'{p.stock_actual} {p.unidad_medida}', lbl7c),
                Paragraph(f'S/ {v:,.0f}', ParagraphStyle('g', fontSize=7, fontName='Helvetica-Bold', textColor=GOLD, alignment=TA_CENTER)),
            ])
        col_der = [0.6*cm, ancho_der - 5.5*cm, 2.2*cm, 2.5*cm]
        t_top = Table(top_data, colWidths=col_der)
        t_top.setStyle(TableStyle([
            ('SPAN',          (0, 0), (-1, 0)),
            ('BACKGROUND',    (0, 0), (-1, 0), NAVY),
            ('TEXTCOLOR',     (0, 0), (-1, 0), colors.white),
            ('BACKGROUND',    (0, 1), (-1, 1), LIGHT),
            ('ROWBACKGROUNDS',(0, 2), (-1, -1), [colors.white, LIGHT]),
            ('GRID',          (0, 0), (-1, -1), 0.25, LGRAY),
            ('TOPPADDING',    (0, 0), (-1, -1), 5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
            ('LEFTPADDING',   (0, 2), (1, -1),  5),
        ]))

        tabla_doble = Table([[t_cat, t_top]], colWidths=[ancho_izq, ancho_der])
        tabla_doble.setStyle(TableStyle([
            ('VALIGN',        (0, 0), (-1, -1), 'TOP'),
            ('LEFTPADDING',   (0, 0), (-1, -1), 0),
            ('RIGHTPADDING',  (0, 0), (0, -1),  8),
            ('RIGHTPADDING',  (1, 0), (1, -1),  0),
        ]))
        elementos.append(tabla_doble)
        elementos.append(Spacer(1, 0.35*cm))

        # ── Productos bajo mínimo ──
        if bajo_lista:
            elementos.append(Paragraph('ALERTA: PRODUCTOS BAJO STOCK MINIMO', ParagraphStyle(
                'alerta', fontSize=8, fontName='Helvetica-Bold',
                textColor=RED, spaceBefore=2, spaceAfter=3
            )))
            baj_data = [['Codigo', 'Producto', 'Categoria', 'Stock Actual', 'Stock Minimo', 'Deficit']]
            for p in bajo_lista[:12]:
                deficit = float(p.stock_minimo) - float(p.stock_actual)
                baj_data.append([
                    p.codigo,
                    Paragraph(p.nombre, lbl7),
                    p.categoria.nombre,
                    str(p.stock_actual), str(p.stock_minimo),
                    Paragraph(f'<font color="#DC2626"><b>-{deficit:.0f}</b></font>',
                               ParagraphStyle('d', fontSize=7, fontName='Helvetica', alignment=TA_CENTER))
                ])
            t_baj = Table(baj_data, colWidths=[2*cm, 7*cm, 3.5*cm, 2.5*cm, 2.5*cm, 1.8*cm], repeatRows=1)
            estilo_baj = _estilo_tabla_base()
            for i in range(1, len(baj_data)):
                estilo_baj.add('BACKGROUND', (0, i), (-1, i), ROSE)
            t_baj.setStyle(estilo_baj)
            elementos.append(t_baj)
            elementos.append(Spacer(1, 0.3*cm))

        # ── Resumen movimientos ──
        elementos.append(HRFlowable(width='100%', thickness=0.4, color=LGRAY, spaceAfter=4))
        mov_data = [
            ['RESUMEN DE MOVIMIENTOS', '', '', ''],
            ['Movimientos hoy', str(mov_counts['hoy']),
             'Entradas históricas totales', str(mov_counts['entradas'])],
            ['Salidas históricas totales', str(mov_counts['salidas']),
             'Ajustes históricos totales', str(mov_counts['ajustes'])],
        ]
        t_mov = Table(mov_data, colWidths=[5.5*cm, 2.5*cm, 6.5*cm, 2.5*cm])
        t_mov.setStyle(TableStyle([
            ('SPAN',          (0, 0), (-1, 0)),
            ('BACKGROUND',    (0, 0), (-1, 0), NAVY),
            ('TEXTCOLOR',     (0, 0), (-1, 0), colors.white),
            ('FONTNAME',      (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE',      (0, 0), (-1, 0), 8),
            ('BACKGROUND',    (0, 1), (-1, -1), GRAY),
            ('GRID',          (0, 0), (-1, -1), 0.25, LGRAY),
            ('FONTNAME',      (0, 1), (-1, -1), 'Helvetica'),
            ('FONTNAME',      (1, 1), (1, -1),  'Helvetica-Bold'),
            ('FONTNAME',      (3, 1), (3, -1),  'Helvetica-Bold'),
            ('FONTSIZE',      (0, 1), (-1, -1), 8),
            ('TEXTCOLOR',     (1, 1), (1, -1),  BLUE),
            ('TEXTCOLOR',     (3, 1), (3, -1),  BLUE),
            ('TOPPADDING',    (0, 0), (-1, -1), 5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
            ('LEFTPADDING',   (0, 0), (-1, -1), 8),
            ('ALIGN',         (1, 0), (1, -1),  'CENTER'),
            ('ALIGN',         (3, 0), (3, -1),  'CENTER'),
        ]))
        elementos.append(t_mov)

        doc.build(elementos, onFirstPage=footer_fn, onLaterPages=footer_fn)
        return response


# ─────────────────────────────────────────────
# HEALTH CHECK — público, sin autenticación
# ─────────────────────────────────────────────
class HealthCheckView(APIView):
    permission_classes     = []
    authentication_classes = []

    def get(self, request):
        from django.db import connection
        from django.conf import settings as djs
        checks = {}
        try:
            with connection.cursor() as cur:
                cur.execute('SELECT 1')
            checks['database'] = 'ok'
        except Exception as e:
            checks['database'] = f'error: {e}'
        checks['app']       = 'ok'
        checks['timestamp'] = timezone.now().isoformat()
        checks['debug']     = djs.DEBUG
        checks['version']   = '1.0.0'
        ok = all(v == 'ok' for k, v in checks.items()
                 if k not in ('timestamp', 'debug', 'version'))
        return Response(checks, status=status.HTTP_200_OK if ok else status.HTTP_503_SERVICE_UNAVAILABLE)


# ─────────────────────────────────────────────
# AUDITORÍA — listado y exportación PDF (solo ADMIN)
# ─────────────────────────────────────────────
class AuditLogListView(APIView):
    permission_classes = [EsAdmin]

    def get(self, request):
        from .models import AuditLog
        fi = request.query_params.get('fecha_inicio')
        ff = request.query_params.get('fecha_fin')
        qs = AuditLog.objects.select_related('usuario').order_by('-timestamp')
        if fi: qs = qs.filter(timestamp__date__gte=fi)
        if ff: qs = qs.filter(timestamp__date__lte=ff)
        data = [
            {
                'id':          a.id,
                'timestamp':   a.timestamp.strftime('%d/%m/%Y %H:%M:%S'),
                'usuario':     a.usuario.nombre_completo if a.usuario else '—',
                'accion':      a.get_accion_display(),
                'descripcion': a.descripcion,
                'ip_address':  a.ip_address or '—',
            }
            for a in qs[:500]
        ]
        return Response({'total': qs.count(), 'logs': data})


class ExportarAuditLogPDFView(APIView):
    permission_classes = [EsAdmin]

    def get(self, request):
        from .models import AuditLog
        fi      = request.query_params.get('fecha_inicio')
        ff      = request.query_params.get('fecha_fin')
        usuario = request.user.nombre_completo

        qs = AuditLog.objects.select_related('usuario').order_by('-timestamp')
        if fi: qs = qs.filter(timestamp__date__gte=fi)
        if ff: qs = qs.filter(timestamp__date__lte=ff)
        logs = list(qs[:1000])

        response = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = 'attachment; filename="auditoria.pdf"'
        doc = SimpleDocTemplate(
            response, pagesize=landscape(A4),
            leftMargin=1.5*cm, rightMargin=1.5*cm,
            topMargin=1.5*cm, bottomMargin=1.8*cm
        )
        footer_fn2 = lambda c, d: _footer_pdf(c, d, usuario)
        rango = f'{fi or "inicio"} al {ff or "hoy"}' if (fi or ff) else 'Historial completo'

        elementos = []
        elementos += _encabezado_pdf('LOG DE AUDITORIA DE SEGURIDAD', f'{rango}  |  {len(logs)} registros')
        elementos += _kpi_strip([
            ('TOTAL REGISTROS', str(len(logs)),                                          '#1A2E4A'),
            ('MOVIMIENTOS',     str(sum(1 for l in logs if l.accion == 'MOVIMIENTO')),   '#059669'),
            ('LOGINS',          str(sum(1 for l in logs if l.accion == 'LOGIN')),        '#2E75B6'),
            ('OTROS',           str(sum(1 for l in logs if l.accion not in ('MOVIMIENTO','LOGIN'))), '#D97706'),
        ])

        p7  = ParagraphStyle('p7',  fontSize=7,   fontName='Helvetica')
        p7c = ParagraphStyle('p7c', fontSize=7,   fontName='Helvetica', alignment=TA_CENTER)
        p7g = ParagraphStyle('p7g', fontSize=6.5, fontName='Helvetica', textColor=DGRAY)
        accion_bg = {
            'MOVIMIENTO': colors.HexColor('#F0FDF4'),
            'LOGIN':      colors.HexColor('#EFF6FF'),
            'LOGOUT':     colors.HexColor('#F5F3FF'),
            'PRODUCTO':   colors.HexColor('#FFFBEB'),
            'USUARIO':    colors.HexColor('#FEF2F2'),
        }

        cabecera = [['Fecha / Hora', 'Usuario', 'Accion', 'Descripcion', 'IP']]
        filas, cmd = [], []
        for i, log in enumerate(logs):
            cmd.append(('BACKGROUND', (0, i + 1), (-1, i + 1), accion_bg.get(log.accion, colors.white)))
            filas.append([
                Paragraph(log.timestamp.strftime('%d/%m/%Y\n%H:%M:%S'), p7c),
                Paragraph(log.usuario.nombre_completo if log.usuario else '—', p7),
                Paragraph(log.get_accion_display(), p7c),
                Paragraph(log.descripcion[:120] + ('...' if len(log.descripcion) > 120 else ''), p7),
                Paragraph(log.ip_address or '—', p7g),
            ])

        tabla = Table(cabecera + filas, colWidths=[2.8*cm, 4.2*cm, 2.8*cm, 12*cm, 2.6*cm], repeatRows=1)
        estilo = _estilo_tabla_base()
        for c in cmd:
            estilo.add(*c)
        tabla.setStyle(estilo)
        elementos.append(tabla)
        doc.build(elementos, onFirstPage=footer_fn2, onLaterPages=footer_fn2)
        return response
