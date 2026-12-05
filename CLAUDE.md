## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## HSE-SME: quy tắc làm việc
<!-- Rút từ "101 mẹo Claude Code". Mỗi dòng chỉ thêm khi Claude sai lặp lại (mẹo 7). Giữ file ngắn (mẹo 6). -->
- Xác minh trước khi báo xong: chạy build + smoke test Playwright (390px và desktop, console không lỗi). Thất bại thì không tuyên bố thành công, lặp lại tối đa 3 lần.
- Không bịa số liệu, hệ số, điều khoản pháp lý. Chưa chắc ghi `[cần kiểm chứng]`. Ngưỡng nước thải theo GPMT 2986/GPMT-STNMT, nền là QCVN 40:2011/BTNMT cột A × Kq × Kf. EF_GRID, hệ số N₂O, DO proxy chưa kiểm chứng.
- Không dùng LLM viết lại dữ liệu có cấu trúc (số quan trắc, CTNH, văn bản pháp lý): chỉ parse và ghi nguyên văn.
- Phạm vi hiện tại: một file JSX, dữ liệu trong localStorage, không backend/auth. Không thêm backend, tài khoản, theme riêng nếu chưa được yêu cầu.
- "Refactor/cải thiện/tối ưu" phải kèm giới hạn: nêu cái gì đổi, cái gì không đổi. Trước khi sửa cục bộ, liệt kê hành vi phải giữ nguyên.
- Môi trường: container Linux, Playwright có sẵn, proxy chặn Google Fonts và domain Vercel preview. Dừng server cũ bằng `pkill -f next-server`.
- Tên nhánh chữ thường kebab-case. PR luôn draft. Báo cáo cuối nêu URL (PR/preview) và việc người dùng phải tự làm.
- Thao tác khó đảo ngược (xóa dữ liệu, ghi đè file, push) phải hỏi trước. Output chạy trước đó tồn tại thì hỏi "tiếp tục hay làm lại".
