"""POST /parse/file — layout inspection without ingesting into Qdrant."""
from __future__ import annotations

import asyncio
import base64
import io
import tempfile
import time
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile
from loguru import logger
from PIL import Image

from doc_parser.api.schemas import ParsedElementOut, ParsedPageOut, ParseResponse
from doc_parser.pipeline import DocumentParser, ParseResult
from doc_parser.utils.pdf_utils import pdf_page_to_image

router = APIRouter()

_SUPPORTED_EXTENSIONS: frozenset[str] = frozenset({".pdf", ".png", ".jpg", ".jpeg", ".tiff", ".bmp"})
_PREVIEW_DPI = 110
_JPEG_QUALITY = 72
_MAX_PREVIEW_PAGES = 40


def _encode_preview(image: Image.Image) -> tuple[str, int, int]:
    """JPEG-encode a page preview and return (base64, width, height)."""
    rgb = image.convert("RGB")
    buffer = io.BytesIO()
    rgb.save(buffer, format="JPEG", quality=_JPEG_QUALITY, optimize=True)
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return encoded, rgb.width, rgb.height


def _render_pages(path: Path, parse_result: ParseResult) -> list[ParsedPageOut]:
    suffix = path.suffix.lower()
    pages: list[ParsedPageOut] = []
    for index, page in enumerate(parse_result.pages):
        image_b64: str | None = None
        width, height = 1000, 1000
        if index < _MAX_PREVIEW_PAGES:
            if suffix == ".pdf":
                preview = pdf_page_to_image(path, index, dpi=_PREVIEW_DPI)
            else:
                preview = Image.open(path)
            image_b64, width, height = _encode_preview(preview)
        pages.append(
            ParsedPageOut(
                page_num=page.page_num,
                markdown=page.markdown,
                width=width,
                height=height,
                image_base64=image_b64,
                elements=[
                    ParsedElementOut(
                        label=el.label,
                        text=el.text,
                        bbox=el.bbox,
                        score=el.score,
                        reading_order=el.reading_order,
                    )
                    for el in page.elements
                ],
            )
        )
    return pages


@router.post("/file", response_model=ParseResponse, summary="Parse a document for layout inspection")
async def parse_file(
    file: UploadFile = File(..., description="PDF or image to parse without ingesting."),
) -> ParseResponse:
    """Run GLM-OCR layout detection and return pages, elements, and previews."""
    suffix = Path(file.filename).suffix.lower() if file.filename else ""
    if not file.filename or suffix not in _SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{suffix}'. Supported: {sorted(_SUPPORTED_EXTENSIONS)}",
        )

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = Path(tmp.name)

    t0 = time.perf_counter()
    try:
        parser = DocumentParser()
        loop = asyncio.get_running_loop()
        parse_result = await loop.run_in_executor(None, parser.parse_file, tmp_path)
        pages = _render_pages(tmp_path, parse_result)
    except Exception as exc:
        logger.exception("Parse failed for {}: {}", file.filename, exc)
        raise HTTPException(status_code=500, detail=f"Parsing failed: {exc}") from exc
    finally:
        tmp_path.unlink(missing_ok=True)

    return ParseResponse(
        source_file=file.filename,
        total_pages=len(parse_result.pages),
        total_elements=parse_result.total_elements,
        full_markdown=parse_result.full_markdown,
        pages=pages,
        latency_ms=round((time.perf_counter() - t0) * 1000, 2),
    )
