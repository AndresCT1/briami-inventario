"""
Comando: python manage.py poblar_datos [--limpiar]
Puebla la BD con datos realistas de una ferretería peruana.
"""
import random
from datetime import date, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from inventario.models import (
    Usuario, Categoria, Proveedor,
    Producto, MovimientoInventario, DetalleMovimiento,
)

# ─── Catálogo ─────────────────────────────────────────────────────────────────

CATEGORIAS = [
    ('Cemento y Cal',           'CEM', 'Cementos, cales y materiales de fraguado'),
    ('Acero y Fierro',          'ACE', 'Fierros corrugados, lisos, alambres y perfiles'),
    ('Agregados',               'AGR', 'Arenas, gravas, piedra chancada y afirmado'),
    ('Pinturas y Acabados',     'PIN', 'Pinturas látex, esmaltes, barnices y diluyentes'),
    ('Herramientas Manuales',   'HMA', 'Clavos, tornillos, llaves, martillos y accesorios'),
    ('Herramientas Eléctricas', 'HEL', 'Taladros, amoladoras, discos y brocas'),
    ('Tuberías y Conexiones',   'TUB', 'Tubería PVC, CPVC, conexiones y pegamentos'),
    ('Material Eléctrico',      'ELE', 'Cables, interruptores, tomacorrientes y tableros'),
    ('Seguridad y EPP',         'SEG', 'Cascos, guantes, botas, lentes y chalecos'),
    ('Madera y Derivados',      'MAD', 'Triplay, MDF, listones y molduras'),
]

PROVEEDORES = [
    ('Cementos Yura S.A.',           '20100041098', '054-605000', 'ventas@yura.com.pe',         'Av. Jesús s/n, Arequipa'),
    ('Aceros Arequipa S.A.',         '20100112201', '054-384800', 'ventas@acerosarequipa.com',  'Parque Industrial, Arequipa'),
    ('Distribuidora Matos E.I.R.L.', '20453821047', '054-221340', 'matos@ferreteria.pe',        'Calle Mercaderes 312, Arequipa'),
    ('Ferretería La Estrella S.R.L.','20312984756', '054-238900', 'estrella@ferreteria.pe',     'Av. La Marina 450, Arequipa'),
    ('Pinturas Tekno S.A.',          '20100176953', '01-6190000', 'ventas@tekno.com.pe',        'Av. Argentina 2085, Lima'),
    ('Tuboplast S.A.C.',             '20385621049', '054-445520', 'ventas@tuboplast.pe',        'Zona Industrial Majes, Arequipa'),
    ('Indeco S.A.',                  '20100017491', '01-3190000', 'ventas@indeco.com.pe',       'Av. Venezuela 3456, Lima'),
    ('3M Perú S.A.',                 '20100123805', '01-5170000', 'ventas@3m.com.pe',           'Av. El Derby 254, Lima'),
    ('Maderba S.A.C.',               '20512847391', '054-332100', 'ventas@maderba.pe',          'Av. Industrial 780, Arequipa'),
    ('Sodimac Perú S.A.',            '20393322709', '01-6118000', 'empresas@sodimac.com.pe',    'Av. Aviación 2405, Lima'),
]

# (código, nombre, cat_idx, unidad, costo, stock_min)
PRODUCTOS = [
    # Cemento y Cal (0)
    ('CEM-001', 'Cemento Yura Tipo I 42.5 kg',       0, 'BOL', 28.50, 100),
    ('CEM-002', 'Cemento Mishky 42.5 kg',             0, 'BOL', 27.00,  80),
    ('CEM-003', 'Cemento Andino Tipo V 42.5 kg',      0, 'BOL', 30.00,  50),
    ('CEM-004', 'Cal hidratada bolsa 30 kg',          0, 'BOL',  8.50,  40),
    # Acero y Fierro (1)
    ('ACE-001', 'Fierro corrugado 1/2" x 9 m',       1, 'VAR', 32.00, 100),
    ('ACE-002', 'Fierro corrugado 3/8" x 9 m',       1, 'VAR', 18.50, 150),
    ('ACE-003', 'Fierro corrugado 1/4" x 9 m',       1, 'VAR', 10.20, 200),
    ('ACE-004', 'Fierro liso 1/2" x 9 m',            1, 'VAR', 30.00,  60),
    ('ACE-005', 'Alambre negro N°8 rollo 25 kg',     1, 'KG',   3.80,  80),
    ('ACE-006', 'Malla electrosoldada 15x15 2.4m',   1, 'UND', 55.00,  30),
    # Agregados (2)
    ('AGR-001', 'Arena gruesa m³',                   2, 'M3',  45.00,  10),
    ('AGR-002', 'Arena fina m³',                     2, 'M3',  42.00,  10),
    ('AGR-003', 'Piedra chancada 3/4" m³',           2, 'M3',  55.00,  10),
    ('AGR-004', 'Afirmado m³',                       2, 'M3',  38.00,   8),
    # Pinturas y Acabados (3)
    ('PIN-001', 'Pintura látex blanca Tekno 4 Lt',   3, 'GLN', 38.00,  30),
    ('PIN-002', 'Pintura látex colores Tekno 4 Lt',  3, 'GLN', 42.00,  20),
    ('PIN-003', 'Pintura esmalte blanco 1/4 Gl',     3, 'GLN', 22.00,  25),
    ('PIN-004', 'Thinner acrílico 1 Lt',             3, 'L',    6.50,  40),
    ('PIN-005', 'Sellador multiusos 4 Lt',           3, 'GLN', 35.00,  15),
    # Herramientas Manuales (4)
    ('HMA-001', 'Clavos 3" bolsa 1 kg',              4, 'KG',   4.20,  50),
    ('HMA-002', 'Clavos 4" bolsa 1 kg',              4, 'KG',   4.50,  50),
    ('HMA-003', 'Tornillos drywall 3.5x25 caja 100', 4, 'CAJ',  5.80,  40),
    ('HMA-004', 'Disco de corte 4½" metal',          4, 'UND',  3.80,  60),
    ('HMA-005', 'Disco diamantado 4½" cerámico',     4, 'UND',  9.50,  30),
    # Herramientas Eléctricas (5)
    ('HEL-001', 'Taladro percutor 650W Bosch',       5, 'UND', 280.00,  5),
    ('HEL-002', 'Amoladora 4½" 750W Bosch',          5, 'UND', 195.00,  5),
    ('HEL-003', 'Broca concreto 1/2" SDS',           5, 'UND',  12.00, 20),
    # Tuberías y Conexiones (6)
    ('TUB-001', 'Tubería PVC SAL 4" x 3 m',         6, 'UND', 22.00,  30),
    ('TUB-002', 'Tubería PVC SAL 2" x 3 m',         6, 'UND', 12.50,  30),
    ('TUB-003', 'Codo PVC 4" x 90°',                6, 'UND',  3.50,  50),
    ('TUB-004', 'Tee PVC 4"',                        6, 'UND',  4.20,  40),
    ('TUB-005', 'Pegamento PVC 1/4 Lt',              6, 'UND',  8.00,  25),
    # Material Eléctrico (7)
    ('ELE-001', 'Cable NHX-90 2.5mm² rollo 100m',   7, 'UND', 125.00, 10),
    ('ELE-002', 'Cable NHX-90 4mm² rollo 100m',     7, 'UND', 185.00, 10),
    ('ELE-003', 'Interruptor simple Bticino',        7, 'UND',  12.50, 30),
    ('ELE-004', 'Tomacorriente doble Bticino',       7, 'UND',  14.00, 30),
    ('ELE-005', 'Cinta aislante 3M 18mm x 20m',     7, 'UND',   4.50, 50),
    # Seguridad y EPP (8)
    ('SEG-001', 'Casco de seguridad 3M blanco',      8, 'UND',  28.00, 20),
    ('SEG-002', 'Guantes de cuero par',              8, 'PAR',   8.50, 40),
    ('SEG-003', 'Lentes de seguridad transparentes', 8, 'UND',   6.00, 40),
    ('SEG-004', 'Chaleco reflectivo talla M',        8, 'UND',  18.00, 20),
    ('SEG-005', 'Mascarilla N95 caja x 10 und',      8, 'CAJ',  45.00, 15),
    # Madera y Derivados (9)
    ('MAD-001', 'Triplay lupuna 4mm 1.22x2.44m',    9, 'UND',  38.00, 20),
    ('MAD-002', 'Triplay lupuna 9mm 1.22x2.44m',    9, 'UND',  62.00, 15),
    ('MAD-003', 'MDF 9mm 1.22x2.44m',               9, 'UND',  55.00, 10),
    ('MAD-004', 'Listón tornillo 2"x3" x 3m',       9, 'UND',   9.50, 30),
]

PROV_POR_CAT = {
    0: [0, 2], 1: [1, 3], 2: [2, 3], 3: [4, 9],
    4: [3, 9], 5: [3, 9], 6: [5, 9], 7: [6, 9],
    8: [7, 9], 9: [8, 9],
}

OBRAS = [
    'Obra Jr. Sucre 234',      'Proyecto Los Pinos',       'Obra Av. Ejército 890',
    'Construcción Villa Sol',  'Remodelación C. Comercial','Obra Umacollo',
    'Proyecto Sachaca',        'Obra Hunter 560',          'Cliente mostrador',
    'Obra Cerro Colorado',     'Proyecto Cayma',           'Venta al por mayor',
    'Obra JLByR 120',          'Proyecto Tiabaya',         'Cliente frecuente Quispe',
]


class Command(BaseCommand):
    help = 'Puebla la base de datos con datos de prueba de ferretería'

    def add_arguments(self, parser):
        parser.add_argument('--limpiar', action='store_true',
                            help='Elimina todos los datos antes de poblar')

    def handle(self, *args, **options):
        if options['limpiar']:
            self._limpiar()

        with transaction.atomic():
            self._contadores = {'ENTRADA': 0, 'SALIDA': 0, 'AJUSTE': 0}
            admin  = self._crear_usuarios()
            cats   = self._crear_categorias()
            provs  = self._crear_proveedores()
            prods  = self._crear_productos(cats)
            self._crear_movimientos(prods, provs, admin)

        total_movs = MovimientoInventario.objects.count()
        total_det  = DetalleMovimiento.objects.count()
        valorizacion = sum(
            float(p.stock_actual) * float(p.costo_promedio)
            for p in Producto.objects.all()
        )
        self.stdout.write(self.style.SUCCESS(
            f'\nDatos creados correctamente.\n'
            f'  Categorias:   {len(cats)}\n'
            f'  Proveedores:  {len(provs)}\n'
            f'  Productos:    {len(prods)}\n'
            f'  Movimientos:  {total_movs}  '
            f'(ENT: {self._contadores["ENTRADA"]}  '
            f'SAL: {self._contadores["SALIDA"]}  '
            f'AJU: {self._contadores["AJUSTE"]})\n'
            f'  Lineas Kardex:{total_det}\n'
            f'  Valorizacion: S/ {valorizacion:,.2f}\n'
            f'\n  admin / admin123\n'
            f'  almacen / almacen123\n'
            f'  supervisor / super123\n'
        ))

    # ── Limpieza ─────────────────────────────────────────────────────────────
    def _limpiar(self):
        self.stdout.write('  Limpiando datos...')
        DetalleMovimiento.objects.all().delete()
        MovimientoInventario.objects.all().delete()
        Producto.objects.all().delete()
        Proveedor.objects.all().delete()
        Categoria.objects.all().delete()
        Usuario.objects.filter(username__in=['admin', 'almacen', 'supervisor']).delete()
        self.stdout.write('  Listo.')

    # ── Usuarios ─────────────────────────────────────────────────────────────
    def _crear_usuarios(self):
        def mkuser(username, nombre, rol, pwd):
            u, creado = Usuario.objects.get_or_create(
                username=username,
                defaults={'nombre_completo': nombre, 'rol': rol, 'activo': True}
            )
            if creado:
                u.set_password(pwd)
                u.save()
            return u

        admin      = mkuser('admin',      'Administrador Briami',   'ADMIN',     'admin123')
        almacen    = mkuser('almacen',    'Juan Quispe Mamani',      'ALMACENERO','almacen123')
        supervisor = mkuser('supervisor', 'María Condori Flores',   'ALMACENERO','super123')
        self.stdout.write('  Usuarios: admin, almacen, supervisor')
        return admin

    # ── Categorías ───────────────────────────────────────────────────────────
    def _crear_categorias(self):
        cats = []
        for nombre, prefijo, desc in CATEGORIAS:
            cat, _ = Categoria.objects.get_or_create(
                nombre=nombre,
                defaults={'prefijo': prefijo, 'descripcion': desc}
            )
            cats.append(cat)
        self.stdout.write(f'  Categorias: {len(cats)}')
        return cats

    # ── Proveedores ──────────────────────────────────────────────────────────
    def _crear_proveedores(self):
        provs = []
        for nombre, ruc, tel, correo, dir_ in PROVEEDORES:
            p, _ = Proveedor.objects.get_or_create(
                ruc=ruc,
                defaults={'nombre': nombre, 'telefono': tel, 'correo': correo, 'direccion': dir_}
            )
            provs.append(p)
        self.stdout.write(f'  Proveedores: {len(provs)}')
        return provs

    # ── Productos ────────────────────────────────────────────────────────────
    def _crear_productos(self, cats):
        prods = []
        for codigo, nombre, cat_idx, unidad, _, stock_min in PRODUCTOS:
            p, _ = Producto.objects.get_or_create(
                codigo=codigo,
                defaults={
                    'nombre':        nombre,
                    'categoria':     cats[cat_idx],
                    'unidad_medida': unidad,
                    'stock_minimo':  Decimal(str(stock_min)),
                    'stock_actual':  Decimal('0'),
                    'costo_promedio':Decimal('0'),
                    'activo':        True,
                }
            )
            prods.append(p)
        self.stdout.write(f'  Productos: {len(prods)}')
        return prods

    # ── Movimientos ──────────────────────────────────────────────────────────
    def _crear_movimientos(self, prods, provs, admin):
        hoy   = date.today()
        users = list(Usuario.objects.filter(activo=True))
        info  = {prods[i]: (Decimal(str(PRODUCTOS[i][4])), PRODUCTOS[i][2])
                 for i in range(len(prods))}

        # 1. Carga inicial hace 6 meses
        self._entrada_masiva(prods, provs, info,
                             hoy - timedelta(days=180), admin,
                             'Carga inicial de inventario',
                             cant_rango=(100, 250))

        # 2. Ciclo mensual × 5 meses
        for mes in range(5, 0, -1):
            inicio = hoy - timedelta(days=mes * 30)

            # Reposición mensual grande
            self._entrada_masiva(prods, provs, info,
                                 inicio, admin,
                                 f'Reposicion mensual mes {6 - mes}',
                                 cant_rango=(50, 150))

            # Ventas diarias durante el mes (cada 2 días)
            for dia in range(0, 28, 2):
                fecha   = inicio + timedelta(days=dia)
                usuario = random.choice(users)
                prods_d = [p for p in prods if p.stock_actual > 3]
                if not prods_d:
                    continue
                muestra = random.sample(prods_d, k=min(random.randint(2, 6), len(prods_d)))
                mov     = self._mov('SALIDA', fecha, usuario, random.choice(OBRAS))
                for p in muestra:
                    maximo = max(int(float(p.stock_actual) * 0.25), 1)
                    self._detalle(mov, p, None, Decimal(str(random.randint(1, maximo))), Decimal('0'))

            # Reposición intermedia (a mitad de mes)
            fecha_rep = inicio + timedelta(days=15)
            prods_rep = random.sample(prods, k=random.randint(5, 10))
            mov = self._mov('ENTRADA', fecha_rep, random.choice(users), 'Reposicion intermedia')
            for p in prods_rep:
                costo, cat_idx = info[p]
                precio = round(costo * Decimal(str(random.uniform(0.93, 1.07))), 2)
                prov   = provs[PROV_POR_CAT[cat_idx][random.randint(0, 1)]]
                self._detalle(mov, p, prov, Decimal(str(random.randint(30, 80))), precio)

        # 3. Ajuste de inventario conteo físico (hace ~45 días)
        mov = self._mov('AJUSTE', hoy - timedelta(days=45), admin, 'Conteo fisico trimestral')
        for p in random.sample(prods, k=8):
            p.refresh_from_db()
            delta = Decimal(str(random.randint(-8, 8)))
            nuevo = max(p.stock_actual + delta, Decimal('0'))
            if nuevo != p.stock_actual:
                self._detalle(mov, p, None, nuevo, Decimal('0'))

        # 4. Semana pasada — movimientos frecuentes
        for dias_atras in [6, 5, 4, 3, 2, 1]:
            fecha   = hoy - timedelta(days=dias_atras)
            usuario = random.choice(users)

            if dias_atras in [6, 3, 1]:
                prods_e = random.sample(prods, k=random.randint(4, 8))
                mov = self._mov('ENTRADA', fecha, admin, 'Compra semanal')
                for p in prods_e:
                    costo, cat_idx = info[p]
                    precio = round(costo * Decimal(str(random.uniform(0.95, 1.05))), 2)
                    prov   = provs[PROV_POR_CAT[cat_idx][0]]
                    self._detalle(mov, p, prov, Decimal(str(random.randint(20, 80))), precio)

            prods_d = [p for p in prods if p.stock_actual > 2]
            if prods_d:
                muestra = random.sample(prods_d, k=min(random.randint(3, 7), len(prods_d)))
                mov = self._mov('SALIDA', fecha, usuario, random.choice(OBRAS))
                for p in muestra:
                    maximo = max(int(float(p.stock_actual) * 0.2), 1)
                    self._detalle(mov, p, None, Decimal(str(random.randint(1, maximo))), Decimal('0'))

        # 5. Ajuste de hoy
        mov = self._mov('AJUSTE', hoy, admin, 'Ajuste de diferencias diario')
        for p in random.sample(prods, k=3):
            p.refresh_from_db()
            delta = Decimal(str(random.randint(-3, 3)))
            nuevo = max(p.stock_actual + delta, Decimal('0'))
            if nuevo != p.stock_actual:
                self._detalle(mov, p, None, nuevo, Decimal('0'))

    # ── Helpers ──────────────────────────────────────────────────────────────
    def _entrada_masiva(self, prods, provs, info, fecha, usuario, obs, cant_rango):
        mov = self._mov('ENTRADA', fecha, usuario, obs)
        for prod in prods:
            costo, cat_idx = info[prod]
            precio = round(costo * Decimal(str(random.uniform(0.92, 1.08))), 2)
            cant   = Decimal(str(random.randint(*cant_rango)))
            prov   = provs[PROV_POR_CAT[cat_idx][0]]
            self._detalle(mov, prod, prov, cant, precio)

    def _mov(self, tipo, fecha, usuario, obs=''):
        self._contadores[tipo] += 1
        prefijos = {'ENTRADA': 'ENT', 'SALIDA': 'SAL', 'AJUSTE': 'AJU'}
        nro = f"{prefijos[tipo]}-{self._contadores[tipo]:04d}"
        return MovimientoInventario.objects.create(
            tipo=tipo, fecha=fecha, usuario=usuario,
            observaciones=obs, numero_documento=nro
        )

    def _detalle(self, mov, prod, prov, cantidad, precio):
        prod.refresh_from_db()
        DetalleMovimiento.objects.create(
            movimiento           = mov,
            producto             = prod,
            proveedor            = prov,
            cantidad             = cantidad,
            precio_unitario      = precio,
            saldo_anterior       = Decimal('0'),
            saldo_posterior      = Decimal('0'),
            costo_promedio_nuevo = Decimal('0'),
        )
        prod.refresh_from_db()
