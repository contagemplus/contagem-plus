import os
import pypdfium2

PDF_PATH = r"c:\Users\Isabella\Desktop\Contagem PLUS BACKUP\contagem+\scratch\editorial_prototypes\prototipo_relatorio_executivo_editorial.pdf"
OUT_DIR = os.path.dirname(PDF_PATH)

doc = pypdfium2.PdfDocument(PDF_PATH)
print(f"Total de páginas no protótipo: {len(doc)}")

for i in range(len(doc)):
    page = doc[i]
    img = page.render(scale=2.0).to_pil()
    out_file = os.path.join(OUT_DIR, f"prototipo_p{i+1}.png")
    img.save(out_file)
    print(f"Salvo: {out_file}")

print("Renderização concluída!")
