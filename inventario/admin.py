from django.contrib import admin
from django.utils.html import format_html
from .models import (
    Usuario, Categoria, Proveedor,
    Producto, MovimientoInventario, DetalleMovimiento
)


# ─────────────────────────────────────────────
# USUARIO
# ─────────────────────────────────────────────
@admin.register(Usuario)
class UsuarioAdmin(admin.ModelAdmin):
    list_display  = ("username", "nombre_completo", "rol", "activo")
    list_filter   = ("rol", "activo")
    search_fields = ("username", "nombre_completo")
    ordering      = ("nombre_completo",)


# ─────────────────────────────────────────────
# CATEGORÍA
# ─────────────────────────────────────────────
@admin.register(Categoria)
class CategoriaAdmin(admin.ModelAdmin):
    list_display  = ("nombre", "descripcion")
    search_fields = ("nombre",)
    ordering      = ("nombre",)


# ─────────────────────────────────────────────
# PROVEEDOR
# ─────────────────────────────────────────────
@admin.register(Proveedor)
class ProveedorAdmin(admin.ModelAdmin):
    list_display  = ("nombre", "ruc", "telefono", "correo")
    search_fields = ("nombre", "ruc")
    ordering      = ("nombre",)


# ─────────────────────────────────────────────
# PRODUCTO
# ─────────────────────────────────────────────
@admin.register(Producto)
class ProductoAdmin(admin.ModelAdmin):
    list_display  = (
        "codigo", "nombre", "categoria",
        "unidad_medida", "stock_actual",
        "stock_minimo", "costo_promedio", "activo"
    )
    list_filter   = ("categoria", "unidad_medida", "activo")
    search_fields = ("codigo", "nombre")
    ordering      = ("nombre",)
    readonly_fields = ("costo_promedio", "stock_actual", "created_at", "updated_at")


# ─────────────────────────────────────────────
# DETALLE INLINE para MovimientoInventario
# ─────────────────────────────────────────────
class DetalleMovimientoInline(admin.TabularInline):
    model       = DetalleMovimiento
    extra       = 1
    fields      = (
        "producto", "proveedor", "cantidad",
        "precio_unitario", "saldo_anterior",
        "saldo_posterior", "costo_promedio_nuevo"
    )
    readonly_fields = ("saldo_anterior", "saldo_posterior", "costo_promedio_nuevo")


# ─────────────────────────────────────────────
# MOVIMIENTO DE INVENTARIO
# ─────────────────────────────────────────────
@admin.register(MovimientoInventario)
class MovimientoInventarioAdmin(admin.ModelAdmin):
    list_display    = ("id", "tipo", "fecha", "usuario", "numero_documento", "created_at")
    list_filter     = ("tipo", "fecha")
    search_fields   = ("numero_documento", "usuario__nombre_completo")
    ordering        = ("-created_at",)
    readonly_fields = ("created_at",)
    inlines         = [DetalleMovimientoInline]


# ─────────────────────────────────────────────
# DETALLE DE MOVIMIENTO (vista directa)
# ─────────────────────────────────────────────
@admin.register(DetalleMovimiento)
class DetalleMovimientoAdmin(admin.ModelAdmin):
    list_display  = (
        "movimiento", "producto", "proveedor",
        "cantidad", "precio_unitario",
        "saldo_anterior", "saldo_posterior"
    )
    list_filter   = ("movimiento__tipo",)
    search_fields = ("producto__nombre", "producto__codigo")
    readonly_fields = (
        "saldo_anterior", "saldo_posterior", "costo_promedio_nuevo"
    )
