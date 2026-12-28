# Kế hoạch triển khai: Hoàn thiện quản lý AI Agent

**Branch**: `000058-agent-management` | **Ngày**: 2026-12-28 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000058-agent-management/spec.md` và phạm vi repo tại [repos.md](./repos.md)

## Tóm tắt

- **Yêu cầu chính từ spec**: lưu đủ ảnh, nhóm, chỉ dẫn; lọc theo nhóm và trạng thái; ba trạng thái với quy tắc xóa; một luồng sửa.
- **Hướng tiếp cận kỹ thuật**: mở rộng các lớp Agent đang có, không thêm service hay package sản phẩm. Quy tắc trạng thái đặt trong thực thể `Agent`; mỗi thao tác trạng thái có endpoint riêng. Các bảng của agent service vào `flex_core`.
- **Kết quả research**: tám quyết định tại [research.md](./research.md), trong đó người dùng chốt database và bộ test.

## Phạm vi kỹ thuật

- **Trong phạm vi**: API và use case Agent ở `flex-agent-service`; `features/agent-catalog` ở `flex-microfrontend`; release `1.0.0.2` của `flex_core`; Postman collection; dòng `agentdb` trong `system-map.md`.
- **Ngoài phạm vi kỹ thuật**: chat và kênh; chuyển dữ liệu cũ tự động; triển khai agent service lên k3s, gồm role database riêng, manifest và CI/CD; dọn cấu hình bootstrap `agentdb` ở `flex-k8s` và `flex-environment`.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: .NET 9, MediatR 12.5, EF Core 9; Angular 16, Bootstrap 5, CKEditor 5; Liquibase formatted SQL.
- **Service / Repo liên quan**: `Edit`: `flex-agent-service`, `flex-microfrontend`, `flex-database`. `Read`: xem [repos.md](./repos.md).
- **Convention skill áp dụng**: `flex-agent-service` → `flex-dotnet-engineering`, `flex-naming-convention`; `flex-microfrontend` → `flex-frontend-engineering`; `flex-database` → `flex-database-engineering` và `flex-database/docs/conventions.md`; cả ba → `flex-codebase-architect`.
- **Lưu trữ & Phụ thuộc chính**: PostgreSQL 16 (`flex_core`).
- **Kiểm thử & Đơn vị deploy**: xUnit; Karma/Jasmine; `npm test` và `test:postgres` của `flex-database`; pipeline database hiện có.
- **Mục tiêu hiệu năng & Ràng buộc**: 200 Agent, lọc trong 1 giây. Lọc và phân trang ở client như hiện nay.

## Kiểm tra constitution

*GATE: Đánh giá trước Phase 0 và xác nhận lại sau Phase 1 design.*

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Đủ mapping ở bảng Traceability; NFR-002 trong spec đã cập nhật theo quyết định database |
| Test & Security Gate | Fail | Pass | Backend không còn test; dựng lại bộ gọn theo TQ-007. Mọi endpoint yêu cầu đăng nhập |
| Compatibility & DB Placement (VI) | Fail | Pass | Tài liệu mâu thuẫn; người dùng chốt `flex_core` (TQ-001). Contract phá vỡ có một client, phát hành cùng đợt |
| Observability & Complexity Gate | Pass | Pass | Log sự kiện có người thực hiện, không ghi nội dung; không thêm package sản phẩm |
| Specialist Skill Gate | Pass | Pass | Năm skill ở mục Bối cảnh kỹ thuật |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Database đích | `flex_core`, release `1.0.0.2` | Người dùng chốt; pipeline có sẵn | `agentdb` riêng |
| DEC-002 | Lưu ảnh | Bảng `agent_avatars`, gửi kèm khi lưu | Lưu trọn vẹn trong một transaction | MinIO; endpoint tải lên riêng |
| DEC-003 | Hiển thị ảnh | `app-agent-avatar` tải qua `HttpClient` | Giữ yêu cầu đăng nhập | Ảnh công khai; token trên URL |
| DEC-004 | Đổi trạng thái | Phương thức của `Agent` và ba endpoint | Một nơi giữ quy tắc | `status` trong yêu cầu sửa |
| DEC-005 | Xung đột trạng thái | `Status` là concurrency token | Đúng AC-017, không thêm cột | `xmin`; chỉ kiểm tra trước |
| DEC-006 | An toàn chỉ dẫn | Chỉ hiển thị qua CKEditor | Không cần thư viện mới | HtmlSanitizer |
| DEC-007 | Test backend | Dựng lại bộ gọn | Người dùng chốt | Khôi phục toàn bộ; bỏ test |
| DEC-008 | Chưa lưu | Guard `canDeactivate` và `beforeunload` | Phủ cả menu và nút quay lại | Chỉ nút Hủy |

## Thiết kế tổng quan

- **Luồng xử lý chính**:
  1. Tạo hoặc sửa: trang chi tiết gửi thông tin và ảnh mới nếu có → handler kiểm tra → `Agent` cập nhật nội dung → lưu Agent và ảnh trong một lần commit.
  2. Đổi trạng thái: danh sách hoặc trang chi tiết gọi endpoint tương ứng → handler nạp Agent → `Agent` kiểm tra chuyển trạng thái → commit → trả Agent mới.
  3. Danh sách: truy vấn chiếu, không lấy chỉ dẫn và nội dung ảnh → client lọc nhóm, trạng thái, từ khóa.
- **Component / Module tham gia & Boundary**:
  - `Domain/Agents`: `Agent` có `UpdateProfile`, `Publish`, `Deactivate`, `Reactivate`, `CanDelete`; `AgentCategory` theo mẫu `AgentStatus`; `AgentAvatar`.
  - `Application/Agents`: một command `ChangeAgentStatus` nhận thao tác cần làm, vì ba thao tác chỉ khác phương thức gọi; query `GetAgentAvatar`; `AgentAvatarPolicy` xác định định dạng và kích thước; danh sách dùng `AgentSummary`.
  - `Api`: controller giữ mỏng, ánh xạ kết quả sang mã HTTP.
  - Frontend: nhãn trạng thái và nhóm khai báo một lần, dùng chung cho danh sách, chi tiết và modal. Bỏ `agent-form-modal`.
- **Giao diện**:
  - Nút lưu: "Tạo Agent và tiếp tục" khi tạo, "Lưu và tiếp tục" khi chưa phát hành, "Lưu" cho hai trạng thái còn lại. Bỏ "Lưu nháp" và "Lưu và phát hành lại".
  - "Phát hành", "Ngừng hoạt động", "Kích hoạt lại" là nút riêng, bị khóa khi còn thay đổi chưa lưu.
  - Agent cũ thiếu chỉ dẫn hiển thị ô trống, không điền nội dung mẫu.
- **Luồng lỗi & Idempotency / Concurrency**: nút bị khóa khi đang gửi; unique index chặn tạo trùng; thao tác trạng thái lặp lại trả 409. Interceptor hiện thông báo lỗi, component không hiện thêm; form giữ nguyên nội dung.

## Traceability từ spec sang thiết kế kỹ thuật

Viết tắt: BE = `flex-agent-service/src`, FE = `flex-microfrontend/src/app/features/agent-catalog`, DB = `flex-database/databases/flex_core`.

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| MVP-001 / US-001 / FR-001 | P1 | Lưu và trả đủ trường | BE `Domain/Agents`, `Application/Agents`; FE `agent-editor-wizard` | POST, PUT, GET theo id | `agents`, `agent_avatars` | Test handler; test FE; quickstart 1 |
| US-001 / FR-002, FR-003 | P1 | Kiểm tra ở DTO, handler và form | BE `Api/DTOs`, `Commands`; FE `agent-step-general` | Mã lỗi 400, 409 | Ràng buộc `agents` | Test handler; quickstart 2 |
| US-001 / FR-004 | P1 | Nhận diện byte đầu file, giới hạn 2 MB | BE `AgentAvatarPolicy` | `AGENT_AVATAR_INVALID` | `agent_avatars` | Test từng định dạng và biên 2 MB |
| US-001, US-002 / FR-005 | P1 | Bỏ `onSaveDraft`; chỉ báo thành công khi API thành công | FE `agent-editor-wizard` | Không áp dụng | Không áp dụng | Test FE; quickstart 6 |
| MVP-004 / US-002 / FR-006, FR-007 | P1 | Dùng route xem và sửa hiện có; bỏ popup | FE `agent-list`, `agent-form-modal` | Không áp dụng | Không áp dụng | Test FE; quickstart 4 |
| US-002 / FR-008 | P1 | Bỏ `status` khỏi tạo và sửa | BE `CreateAgent`, `UpdateAgent` | POST, PUT | `agents.status` | Test sửa ở ba trạng thái |
| US-002 / FR-009 | P2 | Guard và `beforeunload` | FE `guards`, `app-routing.module.ts` | Không áp dụng | Không áp dụng | Test guard; quickstart 5 |
| MVP-002 / US-003 / FR-010 | P2 | Lọc kết hợp ở client | FE `agent-list` | GET danh sách | Không áp dụng | Test bộ lọc; quickstart 7 |
| US-003 / FR-011 / BR-002, BR-003 | P1 | Lưu nhóm; bỏ `getAgentCategory` | BE `AgentCategory`; FE `agent-category.config.ts` | `category` | `agents.category` | Test nhóm hợp lệ và sai; quickstart 8 |
| MVP-003 / US-004 / FR-012 | P1 | Một cấu hình nhãn dùng chung | FE `agent-status.config.ts` | `status` | `agents.status` | Test FE; quickstart 9 |
| US-004 / FR-013 / BR-004, BR-005 | P1 | Chuyển trạng thái trong `Agent` | BE `Domain/Agents`, `ChangeAgentStatus` | publish, deactivate, reactivate | `agents.status` | Test mọi tổ hợp trạng thái |
| US-004 / FR-014 | P1 | `CanDelete` và concurrency token | BE `DeleteAgent`, `UnitOfWork` | DELETE, `AGENT_STATUS_CONFLICT` | `agents.status` | Test xóa ba trạng thái và xung đột; quickstart 11 |
| US-004 / FR-015, FR-016 | P1 | Modal xác nhận có tên và hậu quả | FE `agent-delete-confirm-modal`, `agent-deactivate-confirm-modal` | Không áp dụng | Không áp dụng | Test FE; quickstart 9, 10 |
| BR-001 | P1 | Unique index; sửa tên index trong `UnitOfWork` | DB `1.0.0.2`; BE `UnitOfWork` | `AGENT_NAME_DUPLICATE` | `ux_agents_name` | Quickstart mục 4 |
| SEC-001 | P1 | Giữ `[Authorize]` ở controller | BE `AgentsController` | 401 | Không áp dụng | Test 401 qua `WebApplicationFactory`; quickstart 12 |
| SEC-002 | P1 | Chỉ hiển thị qua CKEditor | FE `agent-step-general` | Không áp dụng | `agents.instructions` | Quickstart 13 |
| NFR-001 | P2 | Danh sách không tải chỉ dẫn và ảnh | BE `GetAgents` | GET danh sách | Không áp dụng | Quickstart mục 5 |
| NFR-002 | P2 | Cột mới cho phép `NULL`; chuyển dữ liệu thủ công | DB `1.0.0.2` | Không áp dụng | `agents` | `test:postgres`; đối chiếu số dòng khi chuyển |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Tám bảng mới trong `flex_core` | Chỉ thêm, không chạm bảng identity | `check`, `preview`, `test:postgres` |
| API / Contract | Thêm trường và bốn endpoint; bỏ `status` khi ghi | Phá vỡ với client cũ | Phát hành BE và FE cùng đợt |
| Permission / Security | Không đổi quyền ứng dụng | `flex_auth_app` tự có quyền trên mọi bảng mới của `flex_core`, gồm bảng chứa token kênh đã mã hóa | Nêu ở mục Rollout |
| Logging / Audit | Log tạo, sửa, đổi trạng thái, xóa | Không ghi nội dung chỉ dẫn hoặc ảnh | Đọc log khi chạy quickstart |
| UI / UX | Bỏ popup sửa và hai nút cũ | Người dùng quen popup cần làm quen trang chi tiết | Quickstart 3–6 |
| Job / Worker / Integration | Kênh Facebook dùng tên index mới | Trùng trang vẫn phải báo lỗi đúng | Test `UnitOfWork` theo tên index |

## API/Contract Detail

**Có thay đổi contract không**: Có. Chi tiết và mã lỗi: [contracts/agents-api.md](./contracts/agents-api.md).

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|----------|------|----------|---------------------|-----------------------|
| GET danh sách, GET theo id | API | Thêm trường | Có | `flex-microfrontend` |
| POST, PUT `/api/v1/agents` | API | Nhóm và chỉ dẫn bắt buộc; bỏ `status` | Không | `flex-microfrontend` |
| DELETE `/api/v1/agents/{id}` | API | Từ chối Agent đã phát hành | Không | `flex-microfrontend` |
| avatar, publish, deactivate, reactivate | API | Mới | Có | `flex-microfrontend` |

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Người đã đăng nhập | Có | Có | Có | Có | Có (đổi trạng thái) | Xóa chỉ khi "Chưa phát hành" |
| Người chưa đăng nhập | Không | Không | Không | Không | Không | 401 |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Có.
- **Database đích & Repo chứa migration**: `flex_core`, repo `flex-database`. Căn cứ: dòng `flex_core` trong `core/architecture/system-map.md`, `flex-database/docs/database-catalog.md` và quyết định của người dùng ngày 2026-12-28, thay cho dòng `agentdb`.
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: ba file SQL theo nhóm bảng, mô tả tại [data-model.md](./data-model.md). Không backfill; không chuyển dữ liệu tự động.
- **Rủi ro & Cách xác minh dữ liệu**: `verification.sql` kiểm thêm tám bảng và hai unique index.

## Chiến lược kiểm thử

- **Unit test**: chuyển trạng thái (mọi tổ hợp), nhóm, `AgentAvatarPolicy`, ánh xạ tên index.
- **Integration / Contract test**: controller cùng MediatR và EF InMemory cho tạo, sửa, đổi trạng thái, xóa, đọc ảnh, xung đột trạng thái.
- **Permission / Security test**: 401 cho mọi endpoint Agent khi không có token; ảnh giả định dạng bị từ chối.
- **E2E / Manual / Quickstart validation**: [quickstart.md](./quickstart.md).
- **Regression test**: spec Karma của trang cấu hình được cập nhật theo contract mới; tạo Agent trước rồi mới mở bước cấu hình; kết nối kênh Meta.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: CẦN CẬP NHẬT
- **Tài liệu cần cập nhật khi đóng feature**: `docs/business/12-agent-creation-and-configuration.md` — luồng đầu-cuối, đối tượng nghiệp vụ, quy tắc (BR-003, BR-005) và kịch bản ngoại lệ.

## Cấu trúc project

### Artifacts của feature

`specs/000058-agent-management/`: `spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/agents-api.md`, `quickstart.md`, `tasks.md` *(sinh bởi `/speckit-tasks`)*.

### Source code

```text
flex-database/
├── databases/flex_core/
│   ├── changelog/db.changelog-master.yaml                          # sửa: include 1.0.0.2
│   ├── changelog/releases/1.0.0.2/
│   │   ├── db.changelog-1.0.0.2.yaml                               # mới
│   │   ├── <YYYYMMDD>_FLX058_add_agent_tables.sql                  # mới: agents, agent_avatars, agent_publish_locations
│   │   ├── <YYYYMMDD>_FLX058_add_conversation_tables.sql           # mới: conversation, message
│   │   └── <YYYYMMDD>_FLX058_add_meta_channel_tables.sql           # mới: ba bảng kết nối Meta
│   ├── docs/domains/agent.md                                       # mới
│   └── verification.sql                                            # sửa
├── docs/database-catalog.md                                        # sửa
└── old_data/README.md                                              # sửa: đích của agentdb

flex-agent-service/
├── Flex.Agent.sln                                                  # sửa: thêm project test
├── src/Flex.Agent.Domain/Agents/
│   ├── Agent.cs                                                    # sửa
│   ├── AgentCategory.cs                                            # mới
│   └── AgentAvatar.cs                                              # mới
├── src/Flex.Agent.Application/
│   ├── Abstractions/Persistence/IAgentRepository.cs                # sửa
│   └── Agents/
│       ├── AgentDetails.cs                                         # sửa
│       ├── AgentSummary.cs                                         # mới
│       ├── AgentAvatarPolicy.cs                                    # mới
│       ├── AgentStatusConflictException.cs                         # mới
│       ├── Commands/{CreateAgent,UpdateAgent,DeleteAgent}/         # sửa
│       ├── Commands/ChangeAgentStatus/ChangeAgentStatusCommand.cs  # mới
│       ├── Queries/GetAgents/                                      # sửa
│       └── Queries/GetAgentAvatar/GetAgentAvatarQuery.cs           # mới
├── src/Flex.Agent.Infrastructures/
│   ├── Persistence/AppDbContext.cs                                 # sửa
│   ├── Repositories/{AgentRepository,UnitOfWork}.cs                # sửa
├── src/Flex.Agent.Api/
│   ├── Controllers/AgentsController.cs                             # sửa
│   ├── DTOs/{CreateAgentRequestDto,UpdateAgentRequestDto,AgentResponseDto}.cs  # sửa
│   ├── DTOs/AgentSummaryDto.cs                                     # mới
│   ├── Mappers/AgentMapper.cs                                      # sửa
│   └── appsettings.Example.json                                    # sửa: tên database
└── tests/Flex.Agent.Tests/
    ├── Flex.Agent.Tests.csproj                                     # mới
    └── Agents/                                                     # mới

flex-microfrontend/src/app/
├── app-routing.module.ts                                           # sửa: guard
└── features/agent-catalog/
    ├── agent-catalog.module.ts                                     # sửa
    ├── agent-status.config.ts, agent-category.config.ts            # mới
    ├── guards/unsaved-agent-changes.guard.ts                       # mới
    ├── models/agent.model.ts                                       # sửa
    ├── services/agent.service.ts                                   # sửa
    └── components/
        ├── agent-avatar/                                           # mới
        ├── agent-deactivate-confirm-modal/                         # mới
        ├── agent-delete-confirm-modal/                             # sửa
        ├── agent-editor-wizard/                                    # sửa, gồm steps/agent-step-general
        ├── agent-form-modal/                                       # xóa
        └── agent-list/                                             # sửa

flex.postman_collection.json                                        # sửa: nhóm Agents
core/architecture/system-map.md                                     # sửa: dòng agentdb và flex_core
```

**Quyết định cấu trúc**: mỗi file mới đặt cạnh file cùng loại trong slice Agent. Trang cấu hình đã hơn 500 dòng, nên ảnh, xác nhận ngừng và guard được tách riêng thay vì thêm vào component này. File migration tạo bằng `new-release` và `new-migration`; ngày trong tên file là ngày tạo.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**: (1) migration `1.0.0.2` qua pipeline database; (2) nếu cần, người vận hành chuyển dữ liệu cũ; (3) agent service trỏ `ConnectionStrings:Default` sang `flex_core`; (4) `flex-microfrontend` ngay sau đó. Không dùng feature flag.
- **Điều kiện trước khi chạy trên server dùng chung**: agent service chưa có manifest trong `flex-k8s`. Khi triển khai phải có role database riêng, không dùng role migrator, và xem lại quyền mặc định của `flex_auth_app` trên các bảng Agent. Việc này thuộc feature triển khai riêng.
- **Rollback code/config**: revert hai repo ứng dụng cùng đợt. Bản cũ của service cần cấu hình trỏ lại `agentdb`; thay đổi ghi vào `flex_core` sau khi chuyển không có ở đó.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: các bảng mới không ảnh hưởng service khác nên giữ lại; lỗi schema sửa bằng changeset mới. Kích hoạt khi không tạo hoặc mở được Agent, hoặc khi thông tin lưu bị sai.

## Observability & Debug

- **Log / Metric / Trace cần có**: `agent.created`, `agent.updated`, `agent.status.changed`, `agent.deleted` với `AgentId`, `UserId`, trạng thái trước và sau; `agent.status.conflict` ở mức Warning. Dùng Serilog hiện có.
- **Dữ liệu KHÔNG ĐƯỢC log**: chỉ dẫn, nội dung ảnh, token, chuỗi kết nối.
- **Cách kiểm tra sau release**: mở danh sách, tạo rồi xóa một Agent thử, tìm hai sự kiện tương ứng trong log.

## Theo dõi độ phức tạp

Không có vi phạm.

**Nợ đã biết, không xử lý ở đây**: `meta_account_connections`, `instagram_page_connections` và `facebook_page_connections` không có khóa ngoại tới `agents`. Xóa một Agent chưa phát hành nhưng đã nối kênh sẽ để lại dòng kết nối, và trang đó không gắn được cho Agent khác. Hành vi này đã có từ trước; xử lý cùng tính năng kênh.

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` (nếu chạm repo con) đã rõ, khớp MVP của `spec.md`.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt (trong `research.md` hoặc bảng quyết định ở trên).
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration đã đối chiếu `core/architecture/system-map.md` (hoặc ghi `Không áp dụng`).
- [x] Chiến lược kiểm thử, rollout/rollback và observability (kèm danh mục cấm log secret) đã rõ.
- [x] Khối cấu trúc source code đã thay hoàn toàn bằng path thật (không còn khối mẫu).
- [x] Bảng Kiểm tra constitution không còn blocker chưa được phê duyệt.

<!-- spec-business-hash: 60a2854a2a4f -->
