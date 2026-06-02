from datetime import datetime

from django.db.models import (
    Sum, F, DecimalField, ExpressionWrapper,
    Count, Case, When, IntegerField
)
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER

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

        return Response({
            'total_productos':       len(stock_productos),
            'productos_bajo_minimo': len(bajo_minimo_lista),
            'total_categorias':      Categoria.objects.count(),
            'total_proveedores':     Proveedor.objects.count(),
            'movimientos_hoy':       mov_counts['hoy'],
            'valorizacion_total':    round(float(valorizacion), 2),
            'stock_productos':       stock_productos,
            'bajo_minimo_lista':     bajo_minimo_lista,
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
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                RefreshToken(refresh_token).blacklist()
            except TokenError:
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
# EXPORTAR STOCK A PDF
# ─────────────────────────────────────────────
class ExportarStockPDFView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        productos = Producto.objects.filter(activo=True).select_related('categoria').order_by('nombre')
        response  = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = 'attachment; filename="stock_actual.pdf"'
        doc = SimpleDocTemplate(
            response, pagesize=landscape(A4),
            leftMargin=1.5*cm, rightMargin=1.5*cm,
            topMargin=2*cm, bottomMargin=2*cm
        )
        titulo_style = ParagraphStyle('titulo', fontSize=16, fontName='Helvetica-Bold',
                                      alignment=TA_CENTER, spaceAfter=6)
        sub_style    = ParagraphStyle('sub', fontSize=10, fontName='Helvetica',
                                      alignment=TA_CENTER, spaceAfter=14, textColor=colors.grey)
        elementos = []
        elementos.append(Paragraph("BRIAMI ASOCIADOS S.A.C.", titulo_style))
        elementos.append(Paragraph(
            f"Reporte de Stock Actual - {datetime.now().strftime('%d/%m/%Y %H:%M')}", sub_style
        ))
        data = [['Codigo', 'Producto', 'Categoria', 'Unidad', 'Stock', 'Minimo', 'Costo Prom.', 'Valorizacion', 'Estado']]
        valorizacion_total = 0
        for p in productos:
            valor = float(p.stock_actual) * float(p.costo_promedio)
            valorizacion_total += valor
            data.append([
                p.codigo, p.nombre, p.categoria.nombre, p.unidad_medida,
                str(p.stock_actual), str(p.stock_minimo),
                f"S/ {p.costo_promedio:.2f}", f"S/ {valor:.2f}",
                'Bajo min.' if p.bajo_minimo else 'OK',
            ])
        data.append(['', '', '', '', '', '', 'TOTAL', f"S/ {valorizacion_total:.2f}", ''])
        tabla = Table(data, repeatRows=1)
        tabla.setStyle(TableStyle([
            ('BACKGROUND',     (0, 0),  (-1, 0),  colors.HexColor('#1A2E4A')),
            ('TEXTCOLOR',      (0, 0),  (-1, 0),  colors.white),
            ('FONTNAME',       (0, 0),  (-1, 0),  'Helvetica-Bold'),
            ('FONTSIZE',       (0, 0),  (-1, 0),  9),
            ('ALIGN',          (0, 0),  (-1, -1), 'CENTER'),
            ('ALIGN',          (1, 1),  (2, -1),  'LEFT'),
            ('FONTNAME',       (0, 1),  (-1, -1), 'Helvetica'),
            ('FONTSIZE',       (0, 1),  (-1, -1), 8),
            ('ROWBACKGROUNDS', (0, 1),  (-1, -2), [colors.HexColor('#EBF3FB'), colors.white]),
            ('BACKGROUND',     (0, -1), (-1, -1), colors.HexColor('#1A2E4A')),
            ('TEXTCOLOR',      (0, -1), (-1, -1), colors.white),
            ('FONTNAME',       (0, -1), (-1, -1), 'Helvetica-Bold'),
            ('GRID',           (0, 0),  (-1, -1), 0.3, colors.HexColor('#CCCCCC')),
            ('VALIGN',         (0, 0),  (-1, -1), 'MIDDLE'),
            ('TOPPADDING',     (0, 0),  (-1, -1), 5),
            ('BOTTOMPADDING',  (0, 0),  (-1, -1), 5),
        ]))
        elementos.append(tabla)
        doc.build(elementos)
        return response


# ─────────────────────────────────────────────
# EXPORTAR STOCK A EXCEL
# ─────────────────────────────────────────────
class ExportarStockExcelView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        productos = Producto.objects.filter(activo=True).select_related('categoria').order_by('nombre')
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
        producto = get_object_or_404(Producto, pk=pk)
        detalles = DetalleMovimiento.objects.filter(
            producto=producto
        ).select_related('movimiento', 'movimiento__usuario', 'proveedor').order_by('movimiento__fecha', 'id')

        response = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="kardex_{producto.codigo}.pdf"'

        doc = SimpleDocTemplate(
            response, pagesize=landscape(A4),
            leftMargin=1.5*cm, rightMargin=1.5*cm,
            topMargin=2*cm, bottomMargin=2*cm
        )

        titulo_style = ParagraphStyle('titulo', fontSize=16, fontName='Helvetica-Bold',
                                      alignment=TA_CENTER, spaceAfter=4)
        sub_style    = ParagraphStyle('sub', fontSize=10, fontName='Helvetica',
                                      alignment=TA_CENTER, spaceAfter=14, textColor=colors.grey)

        elementos = []
        elementos.append(Paragraph("BRIAMI ASOCIADOS S.A.C.", titulo_style))
        elementos.append(Paragraph(
            f"Kardex — {producto.nombre} ({producto.codigo}) — {datetime.now().strftime('%d/%m/%Y %H:%M')}",
            sub_style
        ))

        data = [['Fecha', 'Tipo', 'Documento', 'Proveedor', 'Cantidad',
                 'P. Unit.', 'Saldo Ant.', 'Saldo', 'Valorizacion']]
        for d in detalles:
            data.append([
                str(d.movimiento.fecha),
                d.movimiento.get_tipo_display(),
                d.movimiento.numero_documento or '—',
                d.proveedor.nombre if d.proveedor else '—',
                str(d.cantidad),
                f"S/ {d.precio_unitario:.2f}",
                str(d.saldo_anterior),
                str(d.saldo_posterior),
                f"S/ {float(d.cantidad) * float(d.precio_unitario):.2f}",
            ])

        tabla = Table(data, repeatRows=1)
        tabla.setStyle(TableStyle([
            ('BACKGROUND',     (0, 0),  (-1, 0),  colors.HexColor('#1A2E4A')),
            ('TEXTCOLOR',      (0, 0),  (-1, 0),  colors.white),
            ('FONTNAME',       (0, 0),  (-1, 0),  'Helvetica-Bold'),
            ('FONTSIZE',       (0, 0),  (-1, 0),  9),
            ('ALIGN',          (0, 0),  (-1, -1), 'CENTER'),
            ('ALIGN',          (1, 1),  (3, -1),  'LEFT'),
            ('FONTNAME',       (0, 1),  (-1, -1), 'Helvetica'),
            ('FONTSIZE',       (0, 1),  (-1, -1), 8),
            ('ROWBACKGROUNDS', (0, 1),  (-1, -1), [colors.HexColor('#EBF3FB'), colors.white]),
            ('GRID',           (0, 0),  (-1, -1), 0.3, colors.HexColor('#CCCCCC')),
            ('VALIGN',         (0, 0),  (-1, -1), 'MIDDLE'),
            ('TOPPADDING',     (0, 0),  (-1, -1), 5),
            ('BOTTOMPADDING',  (0, 0),  (-1, -1), 5),
        ]))

        elementos.append(tabla)
        doc.build(elementos)
        return response


# ─────────────────────────────────────────────
# EXPORTAR KARDEX A EXCEL
# ─────────────────────────────────────────────
class ExportarKardexExcelView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        producto = get_object_or_404(Producto, pk=pk)
        detalles = DetalleMovimiento.objects.filter(
            producto=producto
        ).select_related('movimiento', 'movimiento__usuario', 'proveedor').order_by('movimiento__fecha', 'id')

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = f"Kardex {producto.codigo}"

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
        c.value     = f"BRIAMI — Kardex: {producto.nombre} ({producto.codigo}) — {datetime.now().strftime('%d/%m/%Y %H:%M')}"
        c.font      = Font(name='Arial', bold=True, size=12, color=NAVY)
        c.alignment = Alignment(horizontal='center', vertical='center')
        ws.row_dimensions[1].height = 28
        ws.row_dimensions[2].height = 4

        headers = ['Fecha', 'Tipo', 'Documento', 'Proveedor', 'Cantidad',
                   'P. Unitario', 'Saldo Anterior', 'Saldo', 'Valorizacion']
        widths  = [14, 12, 16, 22, 12, 14, 16, 12, 16]
        for ci, (h, w) in enumerate(zip(headers, widths), 1):
            hdr_cell(ws.cell(row=3, column=ci), h)
            ws.column_dimensions[openpyxl.utils.get_column_letter(ci)].width = w
        ws.row_dimensions[3].height = 32

        for i, d in enumerate(detalles):
            r    = i + 4
            bg   = EVEN if i % 2 == 0 else WHITE
            fila = [
                str(d.movimiento.fecha),
                d.movimiento.get_tipo_display(),
                d.movimiento.numero_documento or '—',
                d.proveedor.nombre if d.proveedor else '—',
                float(d.cantidad),
                float(d.precio_unitario),
                float(d.saldo_anterior),
                float(d.saldo_posterior),
                float(d.cantidad) * float(d.precio_unitario),
            ]
            for ci, val in enumerate(fila, 1):
                cell           = ws.cell(row=r, column=ci, value=val)
                cell.font      = Font(name='Arial', size=9)
                cell.fill      = PatternFill('solid', fgColor=bg)
                cell.alignment = Alignment(
                    horizontal='left' if ci in [2, 3, 4] else 'center',
                    vertical='center'
                )
                cell.border = borde
            ws.row_dimensions[r].height = 18

        ws.freeze_panes = 'A4'

        response = HttpResponse(
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = f'attachment; filename="kardex_{producto.codigo}.xlsx"'
        wb.save(response)
        return response
