from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import (
    DashboardView,
    PerfilView,
    LogoutView,
    UsuarioViewSet,
    CategoriaViewSet,
    ProveedorViewSet,
    ProductoViewSet,
    MovimientoInventarioViewSet,
    ExportarStockPDFView,
    ExportarStockExcelView,
    ExportarKardexPDFView,
    ExportarKardexExcelView,
    ExportarMovimientosPDFView,
    ExportarMovimientosExcelView,
    ExportarDashboardPDFView,
    HealthCheckView,
    AuditLogListView,
    ExportarAuditLogPDFView,
)

router = DefaultRouter()
router.register(r'usuarios',     UsuarioViewSet,              basename='usuario')
router.register(r'categorias',   CategoriaViewSet,            basename='categoria')
router.register(r'proveedores',  ProveedorViewSet,            basename='proveedor')
router.register(r'productos',    ProductoViewSet,             basename='producto')
router.register(r'movimientos',  MovimientoInventarioViewSet, basename='movimiento')

urlpatterns = [
    # Autenticación JWT
    path('auth/login/',   TokenObtainPairView.as_view(), name='token_obtain'),
    path('auth/refresh/', TokenRefreshView.as_view(),    name='token_refresh'),
    path('auth/logout/',  LogoutView.as_view(),          name='logout'),

    # Perfil y dashboard
    path('perfil/',    PerfilView.as_view(),    name='perfil'),
    path('dashboard/', DashboardView.as_view(), name='dashboard'),

    # Todos los ViewSets
    path('', include(router.urls)),

    # Exportaciones
    path('reportes/stock/pdf/',                  ExportarStockPDFView.as_view(),   name='stock_pdf'),
    path('reportes/stock/excel/',                ExportarStockExcelView.as_view(), name='stock_excel'),
    path('reportes/kardex/<int:pk>/pdf/',        ExportarKardexPDFView.as_view(),       name='kardex_pdf'),
    path('reportes/kardex/<int:pk>/excel/',      ExportarKardexExcelView.as_view(),      name='kardex_excel'),
    path('reportes/movimientos/pdf/',            ExportarMovimientosPDFView.as_view(),   name='movimientos_pdf'),
    path('reportes/movimientos/excel/',          ExportarMovimientosExcelView.as_view(), name='movimientos_excel'),
    path('reportes/dashboard/pdf/',              ExportarDashboardPDFView.as_view(),     name='dashboard_pdf'),
    path('health/',                              HealthCheckView.as_view(),              name='health'),
    path('auditoria/',                           AuditLogListView.as_view(),             name='audit_list'),
    path('auditoria/pdf/',                       ExportarAuditLogPDFView.as_view(),      name='audit_pdf'),
]
