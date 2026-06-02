import logging.handlers
from pathlib import Path
from datetime import timedelta
from decouple import config

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = config('SECRET_KEY')
DEBUG = config('DEBUG', default=False, cast=bool)
ALLOWED_HOSTS = config(
    'ALLOWED_HOSTS',
    default='127.0.0.1,localhost',
    cast=lambda v: [s.strip() for s in v.split(',')]
)

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # Terceros
    'corsheaders',
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'axes',
    # Nuestras apps
    'inventario',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'axes.middleware.AxesMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# Base de datos PostgreSQL
DATABASES = {
    'default': {
        'ENGINE':   'django.db.backends.postgresql',
        'NAME':     config('DB_NAME'),
        'USER':     config('DB_USER'),
        'PASSWORD': config('DB_PASSWORD'),
        'HOST':     config('DB_HOST'),
        'PORT':     config('DB_PORT'),
    }
}

# Usuario personalizado
AUTH_USER_MODEL = 'inventario.Usuario'

AUTHENTICATION_BACKENDS = [
    'axes.backends.AxesStandaloneBackend',
    'django.contrib.auth.backends.ModelBackend',
]

# Django REST Framework
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
}

# JWT — tokens cortos por seguridad, refresh automático en el frontend
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME':          timedelta(minutes=30),
    'REFRESH_TOKEN_LIFETIME':         timedelta(hours=8),
    'ROTATE_REFRESH_TOKENS':          True,
    'BLACKLIST_AFTER_ROTATION':       True,
    'SLIDING_TOKEN_LIFETIME':         timedelta(minutes=30),
    'SLIDING_TOKEN_REFRESH_LIFETIME': timedelta(hours=8),
}

# django-axes — bloqueo de IPs con múltiples intentos fallidos
AXES_FAILURE_LIMIT       = 5
AXES_COOLOFF_TIME        = timedelta(minutes=15)
AXES_LOCKOUT_PARAMETERS  = [['username', 'ip_address']]
AXES_RESET_ON_SUCCESS    = True
AXES_ENABLE_ADMIN        = True
AXES_LOCKOUT_CALLABLE    = None

# Internacionalización
LANGUAGE_CODE = 'es-pe'
TIME_ZONE     = 'America/Lima'
USE_I18N      = True
USE_TZ        = True

# Archivos estáticos
STATIC_URL   = '/static/'
STATIC_ROOT  = BASE_DIR / 'staticfiles'
MEDIA_URL    = '/media/'
MEDIA_ROOT   = BASE_DIR / 'media'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Logging de seguridad y auditoría
LOGS_DIR = BASE_DIR / 'logs'
LOGS_DIR.mkdir(exist_ok=True)

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'detallado': {
            'format': '[%(asctime)s] %(levelname)s %(name)s: %(message)s',
            'datefmt': '%d/%m/%Y %H:%M:%S',
        },
    },
    'handlers': {
        'security_file': {
            'class':       'logging.handlers.RotatingFileHandler',
            'filename':    str(LOGS_DIR / 'security.log'),
            'maxBytes':    5 * 1024 * 1024,
            'backupCount': 5,
            'formatter':   'detallado',
            'encoding':    'utf-8',
        },
        'app_file': {
            'class':       'logging.handlers.RotatingFileHandler',
            'filename':    str(LOGS_DIR / 'app.log'),
            'maxBytes':    5 * 1024 * 1024,
            'backupCount': 5,
            'formatter':   'detallado',
            'encoding':    'utf-8',
        },
        'console': {
            'class':     'logging.StreamHandler',
            'formatter': 'detallado',
        },
    },
    'loggers': {
        'axes': {
            'handlers':  ['security_file', 'console'],
            'level':     'WARNING',
            'propagate': False,
        },
        'django.security': {
            'handlers':  ['security_file'],
            'level':     'WARNING',
            'propagate': False,
        },
        'inventario': {
            'handlers':  ['app_file'],
            'level':     'INFO',
            'propagate': False,
        },
    },
}

# CORS
CORS_ALLOWED_ORIGINS = config(
    'CORS_ALLOWED_ORIGINS',
    default='http://localhost:5173,http://127.0.0.1:5173',
    cast=lambda v: [s.strip() for s in v.split(',')]
)
CORS_ALLOW_CREDENTIALS = True

# Headers de seguridad + HTTPS (solo en producción)
if not DEBUG:
    SECURE_BROWSER_XSS_FILTER      = True
    SECURE_CONTENT_TYPE_NOSNIFF     = True
    X_FRAME_OPTIONS                 = 'DENY'
    SECURE_HSTS_SECONDS             = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS  = True
    SECURE_HSTS_PRELOAD             = True
    SECURE_SSL_REDIRECT             = True
    SESSION_COOKIE_SECURE           = True
    SESSION_COOKIE_HTTPONLY         = True
    SESSION_COOKIE_SAMESITE         = 'Lax'
    CSRF_COOKIE_SECURE              = True
    CSRF_COOKIE_HTTPONLY            = True
    SECURE_PROXY_SSL_HEADER         = ('HTTP_X_FORWARDED_PROTO', 'https')
