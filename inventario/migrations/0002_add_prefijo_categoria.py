import unicodedata
import re
from django.db import migrations, models


def poblar_prefijos(apps, schema_editor):
    """Genera prefijos para categorías existentes."""
    Categoria = apps.get_model('inventario', 'Categoria')
    usados = set()

    def generar(nombre):
        nfkd   = unicodedata.normalize('NFKD', nombre)
        letras = re.sub(r'[^A-Z]', '', nfkd.encode('ASCII', 'ignore').decode().upper())
        base   = (letras[:3] or 'CAT').ljust(3, 'X')
        cand   = base
        i      = 1
        while cand in usados:
            cand = base[:2] + str(i)
            i   += 1
        usados.add(cand)
        return cand

    for cat in Categoria.objects.all().order_by('id'):
        cat.prefijo = generar(cat.nombre)
        cat.save()


class Migration(migrations.Migration):

    dependencies = [
        ('inventario', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='categoria',
            name='prefijo',
            field=models.CharField(blank=True, max_length=5, unique=False),
        ),
        migrations.RunPython(poblar_prefijos, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='categoria',
            name='prefijo',
            field=models.CharField(blank=True, max_length=5, unique=True),
        ),
    ]
