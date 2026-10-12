import os
import glob
import pypdfium2
import pdfplumber

PDF_DIR = r"c:\Users\Isabella\Desktop\Contagem PLUS BACKUP\contagem+\scratch\test_pdfs"
IMG_DIR = os.path.join(PDF_DIR, "images")
os.makedirs(IMG_DIR, exist_ok=True)

pdf_files = sorted(glob.glob(os.path.join(PDF_DIR, "*.pdf")))

print(f"Encontrados {len(pdf_files)} arquivos PDF para auditoria.\n")
results = []

for pdf_path in pdf_files:
    fname = os.path.basename(pdf_path)
    base_name = os.path.splitext(fname)[0]
    
    # 1. Inspeção com pypdfium2 (renderização de imagens)
    pdf_doc = pypdfium2.PdfDocument(pdf_path)
    page_count = len(pdf_doc)
    
    for i in range(page_count):
        page = pdf_doc[i]
        # Renderiza a 150 DPI para inspeção visual nítida
        image = page.render(scale=2.0).to_pil()
        img_path = os.path.join(IMG_DIR, f"{base_name}_p{i+1}.png")
        image.save(img_path)
    
    # 2. Inspeção com pdfplumber (análise de conteúdo e textos)
    with pdfplumber.open(pdf_path) as plum:
        pages_text_len = []
        has_nan = False
        has_undefined = False
        is_empty_page = False
        
        for idx, p in enumerate(plum.pages):
            text = p.extract_text() or ""
            tlen = len(text.strip())
            pages_text_len.append(tlen)
            
            if "NaN" in text:
                has_nan = True
            if "undefined" in text or "null" in text:
                has_undefined = True
            if tlen < 30: # quase vazia
                is_empty_page = True
                
        results.append({
            "file": fname,
            "pages": page_count,
            "page_lengths": pages_text_len,
            "has_nan": has_nan,
            "has_undefined": has_undefined,
            "is_empty_page": is_empty_page
        })

print("="*80)
print(f"{'Arquivo':<45} | {'Págs':<5} | {'Caracteres por Pág'} | {'Status'}")
print("="*80)

for r in results:
    status = "OK"
    notes = []
    if r["has_nan"]: notes.append("Contém NaN")
    if r["has_undefined"]: notes.append("Contém undefined/null")
    if r["is_empty_page"]: notes.append("Possível pág vazia")
    if "executivo" in r["file"] and r["pages"] != 3:
        notes.append(f"ALERTA: Executivo com {r['pages']} págs (esperado 3)")
    
    if notes:
        status = "; ".join(notes)
        
    lens_str = ", ".join(str(l) for l in r["page_lengths"])
    print(f"{r['file']:<45} | {r['pages']:<5} | {lens_str:<25} | {status}")

print("="*80)
