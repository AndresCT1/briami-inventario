from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone

from rest_framework import serializers

from .models import (
    Usuario, Categoria, Proveedor,
    Producto, MovimientoInventario, DetalleMovimiento
)


# ─────────────────────────────────────────────
# USUARIO
# ─────────────────────────────────────────────
class UsuarioSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True, required=True, validators=[validate_password]
    )

    class Meta:
        model  = Usuario
        fields = ['id', 'username', 'nombre_completo', 'rol', 'activo', 'password']

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = Usuario(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop('password', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class UsuarioPerfilSerializer(serializers.ModelSerializer):
    """Solo para ver el perfil, sin contraseña."""
    class Meta:
        model  = Usuario
        fields = ['id', 'username', 'nombre_completo', 'rol', 'activo']


# ─────────────────────────────────────────────
# CATEGORÍA
# ─────────────────────────────────────────────
class CategoriaSerializer(serializers.ModelSerializer):
    total_productos = serializers.SerializerMethodField()

    class Meta:
        model  = Categoria
        fields = ['id', 'nombre', 'descripcion', 'prefijo', 'total_productos']

    def get_total_productos(self, obj):
        return obj.productos.filter(activo=True).count()


# ─────────────────────────────────────────────
# PROVEEDOR
# ─────────────────────────────────────────────
class ProveedorSerializer(serializers.ModelSerializer):
    class Meta:
        model  = Proveedor
        fields = ['id', 'nombre', 'ruc', 'telefono', 'correo', 'direccion']


# ─────────────────────────────────────────────
# PRODUCTO
# ─────────────────────────────────────────────
class ProductoSerializer(serializers.ModelSerializer):
    categoria_nombre = serializers.CharField(
        source='categoria.nombre', read_only=True
    )
    bajo_minimo  = serializers.BooleanField(read_only=True)
    valorizacion = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )

    class Meta:
        model  = Producto
        fields = [
            'id', 'codigo', 'nombre', 'categoria', 'categoria_nombre',
            'unidad_medida', 'costo_promedio', 'stock_actual',
            'stock_minimo', 'bajo_minimo', 'valorizacion', 'activo',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['costo_promedio', 'stock_actual', 'created_at', 'updated_at']


class ProductoListSerializer(serializers.ModelSerializer):
    """Versión reducida para listados."""
    categoria_nombre = serializers.CharField(source='categoria.nombre', read_only=True)
    bajo_minimo      = serializers.BooleanField(read_only=True)

    class Meta:
        model  = Producto
        fields = [
            'id', 'codigo', 'nombre', 'categoria', 'categoria_nombre',
            'unidad_medida', 'stock_actual', 'stock_minimo',
            'costo_promedio', 'bajo_minimo', 'activo'
        ]


# ─────────────────────────────────────────────
# DETALLE DE MOVIMIENTO
# ─────────────────────────────────────────────
class DetalleMovimientoSerializer(serializers.ModelSerializer):
    producto_nombre  = serializers.CharField(source='producto.nombre',        read_only=True)
    producto_codigo  = serializers.CharField(source='producto.codigo',        read_only=True)
    producto_unidad  = serializers.CharField(source='producto.unidad_medida', read_only=True)
    proveedor_nombre = serializers.CharField(source='proveedor.nombre',       read_only=True, allow_null=True)
    valorizacion     = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model  = DetalleMovimiento
        fields = [
            'id', 'producto', 'producto_nombre', 'producto_codigo',
            'producto_unidad', 'proveedor', 'proveedor_nombre',
            'cantidad', 'precio_unitario', 'saldo_anterior',
            'saldo_posterior', 'costo_promedio_nuevo', 'valorizacion'
        ]
        read_only_fields = ['saldo_anterior', 'saldo_posterior', 'costo_promedio_nuevo']


class DetalleMovimientoCreateSerializer(serializers.ModelSerializer):
    """Solo para crear detalles, campos mínimos."""
    class Meta:
        model  = DetalleMovimiento
        fields = ['producto', 'proveedor', 'cantidad', 'precio_unitario']

    def validate_cantidad(self, value):
        if value <= 0:
            raise serializers.ValidationError("La cantidad debe ser mayor a cero.")
        return value

    def validate_precio_unitario(self, value):
        if value < 0:
            raise serializers.ValidationError("El precio unitario no puede ser negativo.")
        return value


# ─────────────────────────────────────────────
# MOVIMIENTO DE INVENTARIO
# ─────────────────────────────────────────────
class MovimientoInventarioSerializer(serializers.ModelSerializer):
    detalles        = DetalleMovimientoSerializer(many=True, read_only=True)
    usuario_nombre  = serializers.CharField(source='usuario.nombre_completo', read_only=True)
    tipo_display    = serializers.CharField(source='get_tipo_display', read_only=True)

    class Meta:
        model  = MovimientoInventario
        fields = [
            'id', 'tipo', 'tipo_display', 'fecha',
            'numero_documento', 'observaciones',
            'usuario', 'usuario_nombre',
            'created_at', 'detalles'
        ]
        read_only_fields = ['usuario', 'created_at']


class MovimientoInventarioCreateSerializer(serializers.ModelSerializer):
    """Para crear un movimiento con sus detalles en una sola petición."""
    detalles         = DetalleMovimientoCreateSerializer(many=True)
    numero_documento = serializers.CharField(read_only=True)

    class Meta:
        model  = MovimientoInventario
        fields = ['tipo', 'fecha', 'observaciones', 'detalles', 'numero_documento']

    def validate_detalles(self, value):
        if not value:
            raise serializers.ValidationError(
                "El movimiento debe tener al menos un producto."
            )
        return value

    def validate(self, data):
        """Validaciones cruzadas entre tipo y detalles."""
        tipo     = data.get('tipo')
        detalles = data.get('detalles', [])

        for detalle in detalles:
            producto = detalle['producto']
            cantidad = detalle['cantidad']

            if tipo == 'ENTRADA' and detalle.get('precio_unitario', 0) <= 0:
                raise serializers.ValidationError(
                    f"El producto '{producto.nombre}' requiere precio unitario en una entrada."
                )

            if tipo == 'SALIDA' and cantidad > producto.stock_actual:
                raise serializers.ValidationError(
                    f"Stock insuficiente para '{producto.nombre}'. "
                    f"Disponible: {producto.stock_actual}, solicitado: {cantidad}."
                )

        return data

    def create(self, validated_data):
        detalles_data = validated_data.pop('detalles')
        usuario       = self.context['request'].user

        with transaction.atomic():
            movimiento = MovimientoInventario.objects.create(
                usuario=usuario, **validated_data
            )
            # Número correlativo por tipo, siempre automático
            prefijos = {'ENTRADA': 'ENT', 'SALIDA': 'SAL', 'AJUSTE': 'AJU'}
            prefijo  = prefijos.get(movimiento.tipo, 'MOV')
            correlativo = MovimientoInventario.objects.filter(
                tipo=movimiento.tipo
            ).count()  # incluye el actual ya creado
            movimiento.numero_documento = f"{prefijo}-{correlativo:04d}"
            movimiento.save(update_fields=['numero_documento'])

            for detalle_data in detalles_data:
                DetalleMovimiento.objects.create(
                    movimiento           = movimiento,
                    saldo_anterior       = 0,
                    saldo_posterior      = 0,
                    costo_promedio_nuevo = 0,
                    **detalle_data
                )

        return movimiento


# ─────────────────────────────────────────────
# KARDEX (vista del historial por producto)
# ─────────────────────────────────────────────
class KardexLineaSerializer(serializers.ModelSerializer):
    fecha            = serializers.DateField(source='movimiento.fecha')
    tipo             = serializers.CharField(source='movimiento.tipo')
    tipo_display     = serializers.CharField(source='movimiento.get_tipo_display')
    numero_documento = serializers.CharField(source='movimiento.numero_documento')
    usuario          = serializers.CharField(source='movimiento.usuario.nombre_completo')
    proveedor_nombre = serializers.CharField(source='proveedor.nombre', allow_null=True)
    valorizacion     = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model  = DetalleMovimiento
        fields = [
            'id', 'fecha', 'tipo', 'tipo_display', 'numero_documento',
            'proveedor_nombre', 'cantidad', 'precio_unitario',
            'saldo_anterior', 'saldo_posterior', 'costo_promedio_nuevo',
            'valorizacion', 'usuario'
        ]
