from pathlib import Path
from base64 import b64decode
from zipfile import ZipFile, ZIP_STORED
root = Path(__file__).parent / 'fixtures'
root.mkdir(exist_ok=True)
with ZipFile(root / 'sample.epub', 'w') as archive:
    archive.writestr('mimetype', 'application/epub+zip', compress_type=ZIP_STORED)
    archive.writestr('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    archive.writestr('OEBPS/content.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:sample</dc:identifier><dc:title>Libro de prueba</dc:title><dc:language>es</dc:language><dc:creator>BookShelf</dc:creator><dc:subject>Science fiction</dc:subject><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="cover" href="cover.png" media-type="image/png" properties="cover-image"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>')
    archive.writestr('OEBPS/cover.png', b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR9sAAAAASUVORK5CYII='))
    archive.writestr('OEBPS/nav.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Indice</title></head><body><nav epub:type="toc" id="toc"><ol><li><a href="a.xhtml">Capitulo primero</a></li><li><a href="b.xhtml">Capitulo segundo</a></li></ol></nav></body></html>')
    for chapter, name in [('a', 'Primera parte'), ('b', 'Segunda parte')]:
        archive.writestr(f'OEBPS/{chapter}.xhtml', f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{name}</title></head><body><h1>{name}</h1><p>Texto de ejemplo de BookShelf.</p></body></html>')
streams = [b'BT /F1 24 Tf 70 700 Td (Primera pagina) Tj ET', b'BT /F1 24 Tf 70 700 Td (Segunda pagina) Tj ET']
objects = [
    b'<< /Type /Catalog /Pages 2 0 R >>',
    b'<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>',
    b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
] + [b'<< /Length %d >>\nstream\n%s\nendstream' % (len(s), s) for s in streams] + [b'<< /Title (PDF de prueba) /Author (Autor PDF) /Subject (History) >>']
data = b'%PDF-1.4\n'
offsets = [0]
for index, obj in enumerate(objects, 1):
    offsets.append(len(data))
    data += b'%d 0 obj\n%s\nendobj\n' % (index, obj)
xref = len(data)
data += b'xref\n0 %d\n0000000000 65535 f \n' % len(offsets)
for offset in offsets[1:]:
    data += b'%010d 00000 n \n' % offset
data += b'trailer\n<< /Size %d /Root 1 0 R /Info 8 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(offsets), xref)
(root / 'sample.pdf').write_bytes(data)

# Optional sparse PDF of more than 400 MiB. The unused stream simulates a
# large document without allocating the contents or committing binary files.
if '--large' in __import__('sys').argv:
    padding = 420 * 1024 * 1024
    with (root / 'large.pdf').open('wb') as output:
        output.write(data[:xref])
        large_offsets = offsets + [output.tell()]
        output.write(b'9 0 obj\n<< /Length %d >>\nstream\n' % padding)
        output.seek(padding, 1)
        output.write(b'\nendstream\nendobj\n')
        large_xref = output.tell()
        output.write(b'xref\n0 %d\n0000000000 65535 f \n' % len(large_offsets))
        for offset in large_offsets[1:]:
            output.write(b'%010d 00000 n \n' % offset)
        output.write(b'trailer\n<< /Size %d /Root 1 0 R /Info 8 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(large_offsets), large_xref))
