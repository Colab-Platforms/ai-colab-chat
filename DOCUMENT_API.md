# Colab AI — Document & Mind Map Generation API

For app developers integrating document generation (PDF, Word, PowerPoint, Excel, CSV and Mind Map).

- **Base URL:** `{API_URL}/documents` (the app uses `NEXT_PUBLIC_API_URL`; local default is `http://localhost:5000/api`)
- **Auth:** `Authorization: Bearer <token>` on every call (roles USER, ADMIN, SUPERADMIN). Every document is scoped to the calling user.
- **Response envelope:** `{ "status": boolean, "data": ..., "message": string }`. On failure `status` is `false` and `message` explains why.
- **Generation is asynchronous.** `POST /documents` returns immediately with `status: "PENDING"`. Poll `GET /documents/:id` until `status` is `COMPLETED` or `FAILED`, then use `fileUrl`.
- **Billing:** generation and the two mind map AI calls are metered against the user's token wallet. The user's plan must include document generation.

## Formats and themes

| `format` | Output | Allowed `theme` values | Default theme |
|---|---|---|---|
| `PDF` | `.pdf` | `professional`, `minimal`, `report` | `professional` |
| `DOCX` | `.docx` | `professional`, `minimal`, `report` | `professional` |
| `XLSX` | `.xlsx` | `professional`, `minimal`, `report` | `professional` |
| `CSV` | `.csv` | `professional`, `minimal`, `report` (no visual effect) | `professional` |
| `PPTX` | `.pptx` | `corporate`, `aurora`, `sunset`, `emerald`, `mono` | `corporate` |
| `MINDMAP` | `.svg` (interactive map is drawn from the stored spec) | `vibrant`, `ocean`, `autumn`, `midnight` | `vibrant` |

If `format` is omitted it defaults to `PDF`. A `theme` that doesn't belong to the chosen format is not rejected by the schema, so always pick from the table above (use the templates endpoint below).

---

## 1. Get templates

`GET /documents/templates`

Returns every theme/template per format, with the colour and font tokens the renderers actually use, so you can build a preview without hard-coding anything.

```json
{
  "status": true,
  "message": "Templates fetched successfully",
  "data": {
    "formats": {
      "PDF":  [ { "key": "professional", "label": "Professional", "description": "...",
                  "tokens": { "accent": "#...", "accentSoft": "#...", "text": "#...", "muted": "#...",
                              "border": "#...", "headingFont": "...", "bodyFont": "...",
                              "headingWeight": 700, "tableHeaderBg": "#...", "tableHeaderText": "#..." } } ],
      "DOCX": [ "same shape as PDF" ],
      "XLSX": [ "same shape as PDF" ],
      "PPTX": [ { "key": "corporate", "label": "...", "description": "...",
                  "tokens": { "bg": "", "bgSoft": "", "accent": "", "accent2": "", "text": "", "muted": "",
                              "onAccent": "", "border": "", "tableHeaderBg": "", "tableHeaderText": "",
                              "headingFontName": "", "bodyFontName": "", "headingBold": true,
                              "titleLayout": "", "decoration": "" } } ],
      "MINDMAP": [ { "key": "vibrant", "label": "Vibrant", "description": "...",
                     "tokens": { "accent": "#...", "accent2": "#...", "bg": "", "rootBg": "", "rootText": "",
                                 "text": "", "muted": "", "branchColors": ["#..."],
                                 "fontFamily": "", "headingWeight": 700 } } ]
    }
  }
}
```

Notes: `CSV` is not listed under `formats`. Use the `key` of a template as the `theme` in the create call.

## 2. Create a document or mind map

`POST /documents` — returns `202 Accepted`

| Field | Type | Required | Notes |
|---|---|---|---|
| `prompt` | string | yes | Max 4000 chars. What the document should contain. |
| `format` | string | no | One of the formats above. Default `PDF`. |
| `theme` | string | no | A template `key` valid for the format. |
| `title` | string | no | Max 200 chars. Placeholder until the model names it. |
| `sourceText` | string | no | Max 60,000 chars. Notes or content to base the document on. |
| `chatId` | integer | no | Attach to one of the user's chats. 404 if it isn't theirs. |
| `messageId` | integer | no | Link to a chat message. |

```bash
curl -X POST "$API_URL/documents" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "prompt": "Create a mind map, about 6-8 main branches, for a Flutter app development roadmap",
    "format": "MINDMAP",
    "theme": "vibrant"
  }'
```

Response `data` is the new document row:

```json
{ "id": 42, "format": "MINDMAP", "status": "PENDING", "title": "Create a mind map...",
  "theme": "vibrant", "fileUrl": null, "fileName": null, "fileSize": null,
  "attempts": 0, "lastError": null, "chatId": null, "createdAt": "...", "updatedAt": "..." }
```

Errors: `400` (validation, out of tokens, or `<format> generation is not available yet`), a plan error if the plan has no document generation, `404` chat not found.

## 3. Check status / get the file

`GET /documents/:id`

Same row as above, without `spec` or `sourceText`. `status` is one of `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`. When `COMPLETED`, `fileUrl`, `fileName` and `fileSize` are set. When `FAILED`, `lastError` says why.

## 4. List documents

`GET /documents?page=1&limit=20&status=COMPLETED&format=MINDMAP&chatId=7`

All query params are optional. `limit` is capped at 100 (default 20). Newest first.

```json
{ "data": { "items": [ { "...document row...", "chat": { "id": 7, "title": "..." } } ],
            "pagination": { "page": 1, "limit": 20, "total": 53, "totalPages": 3 } } }
```

## 5. Get the content (spec)

`GET /documents/:id/spec`

Returns the stored content plus the theme tokens, so you can render your own preview.

```json
{ "data": { "format": "MINDMAP", "specKind": "mindmap", "theme": "vibrant",
            "spec": { "...": "see shapes below" },
            "themeTokens": { "...": "same token shape as the templates endpoint" } } }
```

`specKind` is `document` (PDF, DOCX), `presentation` (PPTX), `workbook` (XLSX, CSV) or `mindmap`. `400` if the document has no content yet.

**Spec shapes**

- Mind map: `{ "title": "...", "root": { "id": "0", "text": "...", "note": "optional", "children": [ { "id": "0.1", "text": "...", "children": [] } ] } }`
  Limits: depth 5, 12 children per node, 250 nodes total, 120 chars per node text, 600 per note. Node ids match `^[A-Za-z0-9_.-]{1,40}$`.
- Document: `{ title, subtitle?, author?, coverPage?, showPageNumbers?, blocks: [...] }`. Block types: `heading`, `paragraph`, `list`, `table`, `callout`, `keyValue`, `quote`, `code`, `image` (https only), `divider`, `pageBreak`. Max 300 blocks.
- Presentation: `{ title, subtitle?, author?, slides: [{ layout?: "title"|"section"|"content", title, subtitle?, blocks[], notes? }] }`. Max 60 slides, 8 blocks per slide.
- Workbook: `{ title, author?, sheets: [{ name, columns: [{ header, type?, width?, total? }], rows: [[...]], freezeHeader?, notes? }] }`. Max 10 sheets, 2000 rows, 30 columns, sheet name up to 31 chars.

## 6. Change title or theme (re-render, no AI call)

`PATCH /documents/:id` — returns `202`

Body: `{ "title": "New title", "theme": "ocean" }` — at least one is required. The document goes back to `PENDING` and re-renders from the stored content. `400` if it is still generating or has no content.

## 7. Save manual edits (mind maps only)

`PUT /documents/:id/spec`

Body: `{ "spec": { "title": "...", "root": { ... } } }` — send the whole tree, keeping your node ids. The title comes from the document row, not from this body. Over-limit trees are rejected (not trimmed). The file refreshes in the background and the status does not change to `PENDING`.

Errors: `400` for non-mind-map formats or an invalid tree; `409` if a re-render is in progress (retry shortly).

## 8. Mind map AI actions

Both bill the user's token wallet.

**Expand a node** — `POST /documents/:id/mindmap/expand`

Body: `{ "nodeId": "0.2", "instruction": "focus on testing" }` (`instruction` optional, max 500 chars).

Returns `{ "children": [ { "id": "n_ab12cd34", "text": "...", "note"?: "...", "children": [...] } ], "tokensUsed": 812 }`. The server does not save these; insert them under the node in your tree and save with `PUT /documents/:id/spec`. `404` if the node isn't in the saved map, `400` if the node is at max depth or max children.

**Ask about the map** — `POST /documents/:id/mindmap/ask`

Body: `{ "question": "What comes first?", "nodeId": "0.1", "history": [ { "role": "user", "content": "..." }, { "role": "assistant", "content": "..." } ] }`. `question` is required (max 1000 chars); `nodeId` is optional and focuses the answer on that branch; `history` holds up to 20 earlier turns.

Returns `{ "answer": "...", "tokensUsed": 640 }`.

## 9. Retry a failed document

`POST /documents/:id/retry` — returns `202`. Only works when `status` is `FAILED`. Reuses the stored content when it exists, so a render or upload failure costs no extra model spend.

## 10. Delete

`DELETE /documents/:id` — returns `{ "id": 42 }`. Also removes the stored file (best effort).

---

## Typical flow

1. `GET /documents/templates` → show the user the templates for their chosen format.
2. `POST /documents` with `prompt`, `format`, `theme` → keep the returned `id`.
3. Poll `GET /documents/:id` every 2–3 seconds until `COMPLETED` (or `FAILED`, then offer `POST /documents/:id/retry`).
4. Download or open `fileUrl`; for mind maps, fetch `GET /documents/:id/spec` to draw it interactively.
5. Optional: `PATCH` to restyle, `PUT .../spec` to save edits, `.../mindmap/expand` and `.../ask` for AI help.

## Not covered

`/studio-templates` is a different feature. It lists IMAGE and VIDEO studio templates only, not document templates.
