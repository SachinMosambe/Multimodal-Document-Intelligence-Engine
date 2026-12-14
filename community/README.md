# Free deployment on Streamlit Community Cloud

1. Sign in at https://share.streamlit.io with GitHub and choose Create app.
2. Select SachinMosambe/Multimodal-Document-Intelligence-Engine and the branch containing this change.
3. Set the main file to community/app.py and select Python 3.12 in Advanced settings. Deploy without secrets.
4. Upload a non-sensitive PDF and verify the Markdown download. Try a scanned page to check English OCR.

Community Cloud reads community/requirements.txt and installs Tesseract from the root packages.txt.
For local use, install Tesseract with English data on PATH, then run from the repository root:

    python -m pip install -r community/requirements.txt
    python -m streamlit run community/app.py

This CPU version uses the project's Markdown assembler, embedded PDF text and English Tesseract OCR on textless pages. Search is literal. The 10 MB and 10 page limits help bound server load. Uploads are processed in memory on the host. Avoid confidential documents. Free apps can sleep.

GLM-OCR layout recognition, vector search, generated answers and the separate Next.js frontend require the full stack. The existing AWS Terraform/ECS resources are separate and can incur charges.
