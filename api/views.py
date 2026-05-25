import json
import os

from google import genai
from google.genai import types
from rest_framework.decorators import api_view
from rest_framework.response import Response


@api_view(['POST'])
def process_medical_text(request):
    """
    Accepts a POST request with a 'text' field containing medical/clinical text.
    Calls the Gemini generative AI model to:
      - Summarise the text in 3 plain-English bullet points (≤ 8th-grade reading level)
      - Identify specific body parts or anatomical structures mentioned

    Returns a JSON object with two keys:
      - summary        : list[str]  – the three bullet-point strings
      - highlight_meshes : list[str]  – anatomical body-part names found in the text
    """

    # ── 1. Extract input ──────────────────────────────────────────────────────
    medical_text = request.data.get('text', '').strip()
    if not medical_text:
        return Response({'error': 'No text provided.'}, status=400)

    # ── 2. Configure Gemini ───────────────────────────────────────────────────
    api_key = os.environ.get('GEMINI_API_KEY', '')
    client = genai.Client(api_key=api_key)

    # ── 3. Build prompt ───────────────────────────────────────────────────────
    prompt = f"""You are a medical translator helping everyday people understand complex clinical language.

Given the medical text below, do the following:
1. Summarise it in exactly 3 bullet points written at an 8th-grade reading level. Each bullet should be a concise, plain-English sentence that anyone can understand.
2. Identify every specific body part or anatomical structure mentioned (e.g. "liver", "left femur", "aortic valve"). If none are mentioned, return an empty list.

Return your answer STRICTLY as a single JSON object with NO additional text, markdown, or code fences — just raw JSON:
{{
  "summary": ["bullet 1", "bullet 2", "bullet 3"],
  "highlight_meshes": ["body part 1", "body part 2"]
}}

Medical text:
\"\"\"{medical_text}\"\"\"
"""

    # ── 4. Call the model ─────────────────────────────────────────────────────
    ai_response = client.models.generate_content(
        model='gemini-2.0-flash',
        contents=prompt,
    )
    raw_text = ai_response.text.strip()

    # Strip markdown code fences if the model wraps its output anyway
    if raw_text.startswith('```'):
        raw_text = raw_text.split('```')[1]          # drop opening fence + lang tag
        if raw_text.lower().startswith('json'):
            raw_text = raw_text[4:]                  # strip "json" lang specifier
        raw_text = raw_text.strip()
    if raw_text.endswith('```'):
        raw_text = raw_text[:-3].strip()

    # ── 5. Parse & return ─────────────────────────────────────────────────────
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError:
        return Response(
            {
                'error': 'AI response was not valid JSON.',
                'raw_response': raw_text,
            },
            status=500,
        )

    return Response(data)
