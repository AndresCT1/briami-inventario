from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework import status
from decimal import Decimal
from .models import Usuario, Categoria, Proveedor, Producto, MovimientoInventario, DetalleMovimiento


# ─────────────────────────────────────────────
# CLASE BASE: configuración común para todos los tests
# ─────────────────────────────────────────────
class BaseTestCase(TestCase):

    def setUp(self):
        """Se ejecuta antes de cada test. Crea datos base."""
        self.client = APIClient()

        # Crear usuario administrador
        self.admin = Usuario.objects.create_superuser(
            username='testadmin',
            nombre_completo='Admin Test',
            password='test1234'
        )

        # Crear usuario almacenero
        self.almacenero = Usuario.objects.create_user(
            username='almacenero1',
            nombre_completo='Almacenero Test',
            rol='ALMACENERO',
            password='test1234'
        )

        # Crear datos base
        self.categoria = Categoria.objects.create(
            nombre='Cemento',
            descripcion='Cementos y morteros'
        )
        self.proveedor = Proveedor.objects.create(
            nombre='Cementos Yura',
            ruc='20100030355',
            telefono='054-123456'
        )
        self.producto = Producto.objects.create(
            categoria=self.categoria,
            codigo='CEM-001',
            nombre='Cemento Yura 42.5kg',
            unidad_medida='BOL',
            stock_minimo=20
        )

    def login(self, usuario='testadmin', password='test1234'):
        """Obtiene token JWT y lo agrega al cliente."""
        url = reverse('token_obtain')
        response = self.client.post(url, {
            'username': usuario,
            'password': password
        }, format='json')
        token = response.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        return response


# ─────────────────────────────────────────────
# TEST 1: AUTENTICACIÓN
# ─────────────────────────────────────────────
class AutenticacionTest(BaseTestCase):

    def test_login_exitoso(self):
        """El login con credenciales correctas devuelve tokens."""
        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_login_credenciales_incorrectas(self):
        """El login con contraseña incorrecta devuelve 401."""
        url = reverse('token_obtain')
        response = self.client.post(url, {
            'username': 'testadmin',
            'password': 'wrongpassword'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_acceso_sin_token_denegado(self):
        """Sin token no se puede acceder a la API."""
        url = reverse('producto-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    
    # ─────────────────────────────────────────────
# TEST 2: CATEGORÍAS
# ─────────────────────────────────────────────
class CategoriaTest(BaseTestCase):

    def test_listar_categorias(self):
        """Un usuario autenticado puede listar categorías."""
        self.login()
        url = reverse('categoria-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

    def test_crear_categoria(self):
        """Un admin puede crear una categoría."""
        self.login()
        url = reverse('categoria-list')
        response = self.client.post(url, {
            'nombre': 'Acero',
            'descripcion': 'Fierro corrugado y alambre'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Categoria.objects.count(), 2)

    def test_no_eliminar_categoria_con_productos(self):
        """No se puede eliminar una categoría que tiene productos activos."""
        self.login()
        url = reverse('categoria-detail', args=[self.categoria.id])
        response = self.client.delete(url)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


# ─────────────────────────────────────────────
# TEST 3: PRODUCTOS
# ─────────────────────────────────────────────
class ProductoTest(BaseTestCase):

    def test_listar_productos(self):
        """Un usuario autenticado puede listar productos."""
        self.login()
        url = reverse('producto-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_crear_producto(self):
        """Un admin puede crear un producto."""
        self.login()
        url = reverse('producto-list')
        data = {
            'codigo':        'ACE-001',
            'nombre':        'Fierro corrugado 1/2"',
            'categoria':     self.categoria.id,
            'unidad_medida': 'VAR',
            'stock_minimo':  50
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Producto.objects.count(), 2)

    def test_stock_inicial_en_cero(self):
        """Un producto recién creado tiene stock en 0."""
        self.assertEqual(self.producto.stock_actual, 0)
        self.assertEqual(self.producto.costo_promedio, 0)

    def test_alerta_bajo_minimo(self):
        """Un producto con stock 0 y mínimo 20 debe estar bajo mínimo."""
        self.assertTrue(self.producto.bajo_minimo)

    # ─────────────────────────────────────────────
# TEST 4: MOVIMIENTOS Y KARDEX
# ─────────────────────────────────────────────
class MovimientoKardexTest(BaseTestCase):

    def test_registrar_entrada(self):
        """Registrar una entrada actualiza el stock correctamente."""
        self.login()
        url = reverse('movimiento-list')
        data = {
            'tipo': 'ENTRADA',
            'fecha': '2026-04-28',
            'numero_documento': 'FAC-001',
            'observaciones': 'Compra inicial',
            'detalles': [{
                'producto': self.producto.id,
                'proveedor': self.proveedor.id,
                'cantidad': 100,
                'precio_unitario': 28.50
            }]
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        # Verificar que el stock se actualizó
        self.producto.refresh_from_db()
        self.assertEqual(self.producto.stock_actual, Decimal('100'))
        self.assertEqual(self.producto.costo_promedio, Decimal('28.5000'))

    def test_costo_promedio_ponderado(self):
        """El costo promedio se recalcula correctamente con dos entradas."""
        self.login()
        url = reverse('movimiento-list')

        # Primera entrada: 100 unidades a 28.50
        self.client.post(url, {
            'tipo': 'ENTRADA',
            'fecha': '2026-04-28',
            'numero_documento': 'FAC-001',
            'detalles': [{
                'producto': self.producto.id,
                'proveedor': self.proveedor.id,
                'cantidad': 100,
                'precio_unitario': 28.50
            }]
        }, format='json')

        # Segunda entrada: 50 unidades a 30.00
        self.client.post(url, {
            'tipo': 'ENTRADA',
            'fecha': '2026-04-29',
            'numero_documento': 'FAC-002',
            'detalles': [{
                'producto': self.producto.id,
                'proveedor': self.proveedor.id,
                'cantidad': 50,
                'precio_unitario': 30.00
            }]
        }, format='json')

        # Costo promedio = (100×28.50 + 50×30.00) / 150 = 29.00
        self.producto.refresh_from_db()
        self.assertEqual(self.producto.stock_actual, Decimal('150'))
        self.assertEqual(self.producto.costo_promedio, Decimal('29.0000'))

    def test_salida_reduce_stock(self):
        """Una salida reduce el stock correctamente."""
        self.login()
        url = reverse('movimiento-list')

        # Primero una entrada
        self.client.post(url, {
            'tipo': 'ENTRADA',
            'fecha': '2026-04-28',
            'numero_documento': 'FAC-001',
            'detalles': [{
                'producto': self.producto.id,
                'proveedor': self.proveedor.id,
                'cantidad': 100,
                'precio_unitario': 28.50
            }]
        }, format='json')

        # Luego una salida de 30 unidades
        self.client.post(url, {
            'tipo': 'SALIDA',
            'fecha': '2026-04-30',
            'numero_documento': 'SAL-001',
            'observaciones': 'Salida a obra Paucarpata',
            'detalles': [{
                'producto': self.producto.id,
                'cantidad': 30,
                'precio_unitario': 0
            }]
        }, format='json')

        self.producto.refresh_from_db()
        self.assertEqual(self.producto.stock_actual, Decimal('70'))

    def test_salida_sin_stock_suficiente(self):
        """No se puede registrar una salida si no hay stock suficiente."""
        self.login()
        url = reverse('movimiento-list')
        data = {
            'tipo': 'SALIDA',
            'fecha': '2026-04-30',
            'numero_documento': 'SAL-001',
            'detalles': [{
                'producto': self.producto.id,
                'cantidad': 999,
                'precio_unitario': 0
            }]
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_kardex_retorna_historial(self):
        """El Kardex retorna el historial completo de movimientos."""
        self.login()

        # Registrar una entrada
        self.client.post(reverse('movimiento-list'), {
            'tipo': 'ENTRADA',
            'fecha': '2026-04-28',
            'numero_documento': 'FAC-001',
            'detalles': [{
                'producto': self.producto.id,
                'proveedor': self.proveedor.id,
                'cantidad': 100,
                'precio_unitario': 28.50
            }]
        }, format='json')

        # Consultar el Kardex
        url = reverse('producto-kardex', args=[self.producto.id])
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['kardex']), 1)
        self.assertEqual(
            response.data['kardex'][0]['tipo'], 'ENTRADA'
        )
        