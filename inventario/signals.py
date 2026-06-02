from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver
from rest_framework.exceptions import ValidationError

from .models import DetalleMovimiento, Producto


@receiver(post_save, sender=DetalleMovimiento)
def actualizar_stock_y_costo_promedio(sender, instance, created, **kwargs):
    """
    Se ejecuta automáticamente cada vez que se guarda un DetalleMovimiento.
    Actualiza el stock_actual y el costo_promedio del producto
    usando el método de Promedio Ponderado.
    """
    if not created:
        return

    tipo = instance.movimiento.tipo

    with transaction.atomic():
        # Bloqueo de fila para evitar condiciones de carrera
        producto = Producto.objects.select_for_update().get(pk=instance.producto.pk)

        stock_anterior = producto.stock_actual
        costo_anterior = producto.costo_promedio
        cantidad       = instance.cantidad
        precio_nuevo   = instance.precio_unitario

        if tipo == "ENTRADA":
            # Fórmula de costo promedio ponderado:
            # Nuevo CP = (stock_ant × costo_ant + cantidad × precio_nuevo) ÷ (stock_ant + cantidad)
            valor_anterior = stock_anterior * costo_anterior
            valor_nuevo    = cantidad * precio_nuevo
            nuevo_stock    = stock_anterior + cantidad

            if nuevo_stock > 0:
                nuevo_costo = (valor_anterior + valor_nuevo) / nuevo_stock
            else:
                nuevo_costo = precio_nuevo

        elif tipo == "SALIDA":
            # Guard de segunda línea para condiciones de carrera (la validación principal
            # está en el serializer, pero select_for_update() serializa el acceso concurrente)
            if cantidad > stock_anterior:
                raise ValidationError(
                    f"Stock insuficiente para '{producto.nombre}'. "
                    f"Disponible: {stock_anterior}, solicitado: {cantidad}."
                )
            nuevo_stock = stock_anterior - cantidad
            nuevo_costo = costo_anterior

        elif tipo == "AJUSTE":
            # La cantidad en ajuste representa el stock FINAL deseado
            nuevo_stock = cantidad
            nuevo_costo = costo_anterior

        else:
            return

        DetalleMovimiento.objects.filter(pk=instance.pk).update(
            saldo_anterior       = stock_anterior,
            saldo_posterior      = nuevo_stock,
            costo_promedio_nuevo = round(nuevo_costo, 4),
        )

        Producto.objects.filter(pk=producto.pk).update(
            stock_actual   = nuevo_stock,
            costo_promedio = round(nuevo_costo, 4),
        )
