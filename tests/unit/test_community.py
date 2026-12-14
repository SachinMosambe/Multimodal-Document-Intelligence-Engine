import pymupdf
import pytest

from community.app import extract


def test_pdf_text():
    with pymupdf.open() as doc:
        doc.new_page().insert_text((50, 50), "Hello PDF")
        assert extract(doc.tobytes()) == ["Hello PDF"]


def test_page_limit():
    with pymupdf.open() as doc:
        for _ in range(11):
            doc.new_page()
        with pytest.raises(ValueError):
            extract(doc.tobytes())
