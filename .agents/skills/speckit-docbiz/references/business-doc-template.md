# Business Document Template

Used by `speckit-docbiz` only for `MODE = create`.

## Writing rules

- Explain the real-world business domain being simulated — not just the system behavior.
- Use plain, concrete language. Prefer examples over abstractions.
- For each business rule, state the real-world origin or rationale if available in spec, not just the rule.
- Do NOT mention framework names, database types, API endpoints, or code-level terms.

## Structure

````markdown
# Nghiệp vụ MVP [NN] — [Feature name from spec]

## Mục đích và phạm vi

[2-4 sentences: business problem, what this MVP simulates, what it deliberately excludes, how it fits the FlexSim roadmap. Reference the spec file path.]

## Bối cảnh nghiệp vụ

[Explain the real-world business domain this MVP simulates — who the real actors are, what they do, how they interact. Use concrete terms. If applicable include a simple ASCII flow.]

## Vai trò trong thị trường thực tế

```text
[ASCII flow showing actor chain, e.g.: Actor A → Actor B → Actor C]
[Mark which segment is the scope of this MVP]
```

[Table: Vai trò | Trách nhiệm thực tế | Trong FlexSim MVP này]

## Luồng nghiệp vụ đầu-cuối

[Numbered list of steps in the full business flow. Mark which steps are IN SCOPE for this MVP and which steps are handled by other actors/MVPs.]

## Đối tượng nghiệp vụ và đầu ra

[Table: Đối tượng | Ý nghĩa trong MVP này]

## Quy tắc nghiệp vụ

[List of BR-* rules in plain language. For each rule, if it has a real-world origin (e.g. exchange regulation), mention it briefly.]

## Kịch bản và ngoại lệ

[Table: Tình huống | Kết quả nghiệp vụ mong đợi]

## Ngoài phạm vi

[Bullet list of what this MVP explicitly does NOT do. For each item, note which future MVP covers it if known from the spec.]

## Truy vết và nguồn tham khảo

- [Đặc tả tính năng](<FEATURE_DIR>/spec.md): user stories, acceptance criteria và ràng buộc kỹ thuật.
[+ any external regulation links or dependency docs extracted from spec Section 17]
````
