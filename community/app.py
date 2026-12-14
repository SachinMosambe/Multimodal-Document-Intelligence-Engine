"""CPU-only Streamlit entry point for Community Cloud."""
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import pymupdf
import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from doc_parser.post_processor import assemble_markdown  # noqa: E402


@dataclass
class Block:
    text: str
    bbox: list[float]
    reading_order: int
    label: str = "paragraph"
    score: float = 1.0


def extract(data: bytes) -> list[str]:
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        if doc.needs_pass or not 1 <= len(doc) <= 10:
            raise ValueError("Upload an unlocked PDF with 1–10 pages.")
        pages = []
        for page in doc:
            blocks = [
                Block(b[4].strip(), list(b[:4]), i)
                for i, b in enumerate(page.get_text("blocks", sort=True))
                if b[6] == 0 and b[4].strip()
            ]
            text = assemble_markdown(blocks)
            if not text:
                scale = min(2.5, 2200 / max(page.rect.width, page.rect.height))
                pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), colorspace=pymupdf.csGRAY)
                result = subprocess.run(
                    ["tesseract", "stdin", "stdout", "-l", "eng"],
                    input=pix.tobytes("png"), capture_output=True, check=True, timeout=20,
                )
                text = result.stdout.decode("utf-8").strip()
            pages.append(text)
        return pages


def main():
    st.set_page_config(page_title="Document Intelligence", page_icon="📄")
    st.title("Document Intelligence")
    st.caption("PDF to Markdown · English OCR on pages without text · 10 pages maximum")
    st.info("Files are processed on the hosting server. Use non-sensitive documents.")
    upload = st.file_uploader("Choose a PDF", type=["pdf"], max_upload_size=10,
                              on_change=lambda: st.session_state.pop("pages", None))
    if upload is None:
        return
    if st.button("Extract text", type="primary"):
        with st.spinner("Reading pages…"):
            try:
                st.session_state.pages = extract(upload.getvalue())
            except (RuntimeError, ValueError, OSError, subprocess.SubprocessError):
                st.error("Extraction failed. Try a smaller, unlocked PDF or check Tesseract.")
                return
    if pages := st.session_state.get("pages"):
        st.download_button("Download Markdown", "\n\n---\n\n".join(pages),
                           "document.md", "text/markdown")
        query = st.text_input("Find pages containing").strip().casefold()
        matches = [i for i, text in enumerate(pages, 1) if query in text.casefold()]
        if matches:
            number = st.selectbox("Page", matches)
            st.text(pages[number - 1] or "No readable text detected.")
        else:
            st.info("No matching pages.")


if __name__ == "__main__":
    main()
