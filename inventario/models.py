from django.db import models
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager
from django.core.validators import MinValueValidator
from django.utils import timezone


# ─────────────────────────────────────────────
# MANAGER DE USUARIO PERSONALIZADO
# ─────────────────────────────────────────────
class UsuarioManager(BaseUserManager):
    def create_user(self, username, nombre_completo, rol, password=None):
        if not username:
            raise ValueError("El usuario debe tener un nombre de usuario.")
        user = self.model(
            username=username,
            nombre_completo=nombre_completo,
            rol=rol,
        )
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, username, nombre_completo, password):
        return self.create_user(username, nombre_completo, "ADMIN", password)


# ─────────────────────────────────────────────
# USUARIO
# ─────────────────────────────────────────────
class Usuario(AbstractBaseUser):
    ROL_CHOICES = [
        ("ADMIN",       "Administrador"),
        ("ALMACENERO",  "Almacenero"),
    ]

    username        = models.CharField(max_length=50, unique=True)
    nombre_completo = models.CharField(max_length=150)
    rol             = models.CharField(max_length=20, choices=ROL_CHOICES)
    activo          = models.BooleanField(default=True)

    # AbstractBaseUser requiere estos campos
    is_active       = models.BooleanField(default=True)
    is_staff        = models.BooleanField(default=False)

    objects  = UsuarioManager()
    USERNAME_FIELD  = "username"
    REQUIRED_FIELDS = ["nombre_completo"]

    class Meta:
        db_table = "usuario"
        verbose_name = "Usuario"
        verbose_name_plural = "Usuarios"

    def __str__(self):
        return f"{self.nombre_completo} ({self.get_rol_display()})"

    def save(self, *args, **kwargs):
        # Mantener is_active sincronizado con activo para que Django Auth los refleje
        self.is_active = self.activo
        super().save(*args, **kwargs)

    def has_perm(self, perm, obj=None):
        return self.rol == "ADMIN"

    def has_module_perms(self, app_label):
        return True


# ─────────────────────────────────────────────
# CATEGORÍA
# ─────────────────────────────────────────────
class Categoria(models.Model):
    nombre      = models.CharField(max_length=100, unique=True)
    descripcion = models.TextField(blank=True)
    prefijo     = models.CharField(max_length=5, unique=True, blank=True)

    class Meta:
        db_table = "categoria"
        verbose_name = "Categoría"
        verbose_name_plural = "Categorías"
        ordering = ["nombre"]

    def __str__(self):
        return self.nombre

    def save(self, *args, **kwargs):
        if not self.prefijo:
            self.prefijo = self._generar_prefijo_unico()
        super().save(*args, **kwargs)

    def _generar_prefijo_unico(self):
        import unicodedata, re
        nfkd    = unicodedata.normalize('NFKD', self.nombre)
        letras  = re.sub(r'[^A-Z]', '', nfkd.encode('ASCII', 'ignore').decode().upper())
        base    = (letras[:3] or 'CAT').ljust(3, 'X')
        cand    = base
        i       = 1
        while Categoria.objects.filter(prefijo=cand).exclude(pk=self.pk).exists():
            cand = base[:2] + str(i)
            i   += 1
        return cand


# ─────────────────────────────────────────────
# PROVEEDOR
# ─────────────────────────────────────────────
class Proveedor(models.Model):
    nombre    = models.CharField(max_length=150)
    ruc       = models.CharField(max_length=11, unique=True, blank=True, null=True)
    telefono  = models.CharField(max_length=20, blank=True)
    correo    = models.EmailField(blank=True)
    direccion = models.TextField(blank=True)

    class Meta:
        db_table = "proveedor"
        verbose_name = "Proveedor"
        verbose_name_plural = "Proveedores"
        ordering = ["nombre"]

    def __str__(self):
        return f"{self.nombre} ({self.ruc or 'sin RUC'})"


# ─────────────────────────────────────────────
# PRODUCTO
# ─────────────────────────────────────────────
class Producto(models.Model):
    UNIDAD_CHOICES = [
        ("UND",  "Unidad"),
        ("KG",   "Kilogramo"),
        ("TON",  "Tonelada"),
        ("M",    "Metro"),
        ("M2",   "Metro cuadrado"),
        ("M3",   "Metro cúbico"),
        ("L",    "Litro"),
        ("BOL",  "Bolsa"),
        ("VAR",  "Varilla"),
        ("PLN",  "Plancha"),
        ("GLN",  "Galón"),
        ("CAJ",  "Caja"),
    ]

    categoria      = models.ForeignKey(
        Categoria, on_delete=models.PROTECT, related_name="productos"
    )
    codigo         = models.CharField(max_length=30, unique=True)
    nombre         = models.CharField(max_length=200)
    unidad_medida  = models.CharField(max_length=10, choices=UNIDAD_CHOICES)
    # Costo promedio ponderado — se recalcula con cada entrada
    costo_promedio = models.DecimalField(
        max_digits=12, decimal_places=4, default=0,
        validators=[MinValueValidator(0)]
    )
    stock_actual   = models.DecimalField(
        max_digits=12, decimal_places=2, default=0,
        validators=[MinValueValidator(0)]
    )
    stock_minimo   = models.DecimalField(
        max_digits=12, decimal_places=2, default=0,
        validators=[MinValueValidator(0)]
    )
    activo         = models.BooleanField(default=True)
    created_at     = models.DateTimeField(auto_now_add=True)
    updated_at     = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "producto"
        verbose_name = "Producto"
        verbose_name_plural = "Productos"
        ordering = ["nombre"]

    def __str__(self):
        return f"[{self.codigo}] {self.nombre}"

    @property
    def bajo_minimo(self):
        """Retorna True si el stock actual está en o por debajo del mínimo."""
        return self.stock_actual <= self.stock_minimo

    @property
    def valorizacion(self):
        """Stock actual × costo promedio ponderado."""
        return round(self.stock_actual * self.costo_promedio, 2)


# ─────────────────────────────────────────────
# MOVIMIENTO DE INVENTARIO (cabecera)
# ─────────────────────────────────────────────
class MovimientoInventario(models.Model):
    TIPO_CHOICES = [
        ("ENTRADA", "Entrada"),
        ("SALIDA",  "Salida"),
        ("AJUSTE",  "Ajuste"),
    ]

    usuario           = models.ForeignKey(
        Usuario, on_delete=models.PROTECT, related_name="movimientos"
    )
    tipo              = models.CharField(max_length=10, choices=TIPO_CHOICES)
    fecha             = models.DateField(default=timezone.now)
    numero_documento  = models.CharField(max_length=50, blank=True)
    observaciones     = models.TextField(blank=True)
    created_at        = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "movimiento_inventario"
        verbose_name = "Movimiento de inventario"
        verbose_name_plural = "Movimientos de inventario"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.get_tipo_display()} #{self.id} — {self.fecha}"


# ─────────────────────────────────────────────
# DETALLE DE MOVIMIENTO (líneas del Kardex)
# ─────────────────────────────────────────────
class DetalleMovimiento(models.Model):
    movimiento       = models.ForeignKey(
        MovimientoInventario, on_delete=models.CASCADE, related_name="detalles"
    )
    producto         = models.ForeignKey(
        Producto, on_delete=models.PROTECT, related_name="detalles"
    )
    # Proveedor solo aplica para entradas; es nullable para salidas y ajustes
    proveedor        = models.ForeignKey(
        Proveedor, on_delete=models.SET_NULL,
        null=True, blank=True, related_name="detalles"
    )
    cantidad         = models.DecimalField(
        max_digits=12, decimal_places=2,
        validators=[MinValueValidator(0.01)]
    )
    precio_unitario  = models.DecimalField(
        max_digits=12, decimal_places=4, default=0,
        validators=[MinValueValidator(0)]
    )
    # Snapshot del Kardex en el momento del movimiento
    saldo_anterior       = models.DecimalField(max_digits=12, decimal_places=2)
    saldo_posterior      = models.DecimalField(max_digits=12, decimal_places=2)
    costo_promedio_nuevo = models.DecimalField(max_digits=12, decimal_places=4)

    class Meta:
        db_table = "detalle_movimiento"
        verbose_name = "Detalle de movimiento"
        verbose_name_plural = "Detalles de movimiento"

    def __str__(self):
        return (
            f"{self.movimiento.get_tipo_display()} | "
            f"{self.producto.nombre} | "
            f"Cant: {self.cantidad} | "
            f"Saldo: {self.saldo_posterior}"
        )

    @property
    def valorizacion(self):
        """Valorización del movimiento: cantidad × precio unitario."""
        return round(self.cantidad * self.precio_unitario, 2)


# ─────────────────────────────────────────────
# LOG DE AUDITORÍA
# ─────────────────────────────────────────────
class AuditLog(models.Model):
    ACCION_CHOICES = [
        ('LOGIN',       'Inicio de sesión'),
        ('LOGOUT',      'Cierre de sesión'),
        ('MOVIMIENTO',  'Movimiento de inventario'),
        ('PRODUCTO',    'Cambio en producto'),
        ('USUARIO',     'Cambio en usuario'),
    ]

    usuario     = models.ForeignKey(
        Usuario, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='auditlogs'
    )
    accion      = models.CharField(max_length=20, choices=ACCION_CHOICES)
    descripcion = models.TextField()
    ip_address  = models.GenericIPAddressField(null=True, blank=True)
    timestamp   = models.DateTimeField(auto_now_add=True)
    extra       = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table            = 'audit_log'
        ordering            = ['-timestamp']
        verbose_name        = 'Log de Auditoría'
        verbose_name_plural = 'Logs de Auditoría'

    def __str__(self):
        return f'[{self.timestamp:%d/%m/%Y %H:%M}] {self.usuario} — {self.get_accion_display()}'
