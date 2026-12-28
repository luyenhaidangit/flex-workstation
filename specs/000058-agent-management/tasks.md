# Tasks: Hoàn thiện quản lý AI Agent

**Đầu vào**: Artifacts thiết kế từ `/specs/000058-agent-management/` (`spec.md`, `plan.md`, `data-model.md`, `contracts/agents-api.md`, `research.md`, `quickstart.md`)  
**Chế độ Spec**: Full  
**Test Gate**: Mỗi story viết test trước và để test fail trước khi code. Phần InMemory không kiểm được (unique index, giao diện, hiệu năng) có task kiểm chứng riêng ở phase cuối.

## Format: `- [ ] T### [P?] [US#?] [OPS?] Mô tả hành động cụ thể kèm file path hoặc command`

- **`[P]`**: chạy song song được trong cùng phase. **`[OPS]`**: cần server thật, credential hoặc quyền của người dùng; chạy xong ghi `[Bằng chứng: kết quả, ngày]` cùng dòng.
- Tên file migration có phần ngày do lệnh scaffold sinh, nên ghi bằng `*`.

---

## Phase 1: Setup (Shared Infrastructure)

**Mục đích**: Có chỗ đặt test backend và release migration.

- [X] T001 [P] Tạo `flex-agent-service/tests/Flex.Agent.Tests/Flex.Agent.Tests.csproj` (net9.0, xUnit, EF Core InMemory, Mvc.Testing; tham khảo bản trước commit `912ef67`) và thêm vào `flex-agent-service/Flex.Agent.sln`; `dotnet build Flex.Agent.sln` thành công
- [X] T002 [P] Trong `flex-database`, chạy `bash scripts/db.sh new-release flex_core 1.0.0.2` rồi `bash scripts/db.sh new-migration flex_core 1.0.0.2 FLX058 <mô_tả>` lần lượt cho `add_agent_tables`, `add_conversation_tables`, `add_meta_channel_tables`; kiểm tra `flex-database/databases/flex_core/changelog/db.changelog-master.yaml` include release mới đúng một lần

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Schema, thực thể và contract đọc mà mọi story cùng dùng.

### Database

- [X] T003 [P] Viết bảng `agents`, `agent_avatars`, `agent_publish_locations` trong `flex-database/databases/flex_core/changelog/releases/1.0.0.2/*_FLX058_add_agent_tables.sql` theo `data-model.md`: `category` và `instructions` cho phép `NULL`, `status` mặc định `inactive`, đủ các ràng buộc `ck_`, unique index `ux_agents_name` (phụ thuộc T002)
- [X] T004 [P] Viết bảng `conversation`, `message` trong `flex-database/databases/flex_core/changelog/releases/1.0.0.2/*_FLX058_add_conversation_tables.sql`, giữ định nghĩa của V1.3 trong `old_data/agentdb/migrations`, đổi tên index sang `ix_`/`ux_` (phụ thuộc T002)
- [X] T005 [P] Viết bảng `meta_account_connections`, `instagram_page_connections`, `facebook_page_connections` trong `flex-database/databases/flex_core/changelog/releases/1.0.0.2/*_FLX058_add_meta_channel_tables.sql`, giữ định nghĩa của V1.4 và V1.5, tạo bảng cha trước, unique index trang Facebook tên `ux_facebook_page_connections_facebook_page_id` (phụ thuộc T002)
- [X] T006 [P] Bổ sung tám bảng, `ux_agents_name` và `ux_facebook_page_connections_facebook_page_id` vào `flex-database/databases/flex_core/verification.sql`
- [X] T007 [P] Mô tả miền Agent trong `flex-database/databases/flex_core/docs/domains/agent.md`; cập nhật `flex-database/docs/database-catalog.md` và dòng `agentdb` trong `flex-database/old_data/README.md` sang đích `flex_core`
- [X] T008 Kiểm tra migration từ `flex-database` bằng `npm test`, `bash scripts/db.sh check flex_core --offline`, `bash scripts/db.sh preview flex_core --offline` và `npm run test:postgres`: SQL xem trước chỉ thêm đối tượng mới, tạo mới và nâng cấp từ `1.0.0.1` cho cùng schema (phụ thuộc T003, T004, T005, T006)

### Backend

- [X] T009 [P] Tạo `flex-agent-service/src/Flex.Agent.Domain/Agents/AgentCategory.cs` với ba mã `internal`, `finance_accounting`, `marketing` theo mẫu `AgentStatus`; không có mã cho "Chưa phân nhóm"
- [X] T010 [P] Tạo `flex-agent-service/src/Flex.Agent.Domain/Agents/AgentAvatar.cs` (AgentId, ContentType, Content)
- [X] T011 Thêm `Category`, `Instructions`, `AvatarUpdatedAt` và `UpdateProfile` (không nhận trạng thái) vào `flex-agent-service/src/Flex.Agent.Domain/Agents/Agent.cs`; tạm giữ `Update` cho tới T030 (phụ thuộc T009)
- [X] T012 Ánh xạ cột mới, `agent_avatars` (1-1, xóa theo Agent) và đặt `Status` làm concurrency token trong `flex-agent-service/src/Flex.Agent.Infrastructures/Persistence/AppDbContext.cs`; đổi tên database mẫu trong `flex-agent-service/src/Flex.Agent.Api/appsettings.Example.json` sang `flex_core`, không ghi giá trị thật (phụ thuộc T010, T011)
- [X] T013 Sửa tên index nhận diện trùng tên và trùng trang Facebook thành `ux_agents_name`, `ux_facebook_page_connections_facebook_page_id` trong `flex-agent-service/src/Flex.Agent.Infrastructures/Repositories/UnitOfWork.cs`; test ánh xạ hai tên này trong `flex-agent-service/tests/Flex.Agent.Tests/Persistence/UnitOfWorkTests.cs` (phụ thuộc T001)
- [X] T014 Trả thêm `category`, `instructions`, `avatarUpdatedAt` khi đọc Agent theo id qua `flex-agent-service/src/Flex.Agent.Application/Agents/AgentDetails.cs`, `flex-agent-service/src/Flex.Agent.Api/DTOs/AgentResponseDto.cs`, `flex-agent-service/src/Flex.Agent.Api/Mappers/AgentMapper.cs` (phụ thuộc T011)
- [X] T015 Tạo `flex-agent-service/tests/Flex.Agent.Tests/Agents/AgentControllerTestContext.cs` dựng controller cùng MediatR và EF InMemory (phụ thuộc T001, T012)

### Frontend

- [X] T016 [P] Cập nhật `flex-microfrontend/src/app/features/agent-catalog/models/agent.model.ts` theo contract; tạo `flex-microfrontend/src/app/features/agent-catalog/agent-status.config.ts` (ba nhãn trạng thái) và `flex-microfrontend/src/app/features/agent-catalog/agent-category.config.ts` (ba nhóm chọn được, nhãn "Chưa phân nhóm" chỉ để hiển thị)

**Checkpoint**: Migration qua kiểm tra, hai ứng dụng build được; bắt đầu từng story.

---

## Phase 3: User Story 1 - Tạo Agent với đầy đủ thông tin (Priority: P1) MVP

**Goal**: Người quản lý tạo Agent và khi mở lại thấy đúng những gì đã nhập.  
**Independent Test**: Tạo Agent đủ ảnh, tên, vai trò, nhóm, chỉ dẫn; tải lại trang; mọi trường đúng và trạng thái là "Chưa phát hành".

### Tests cho User Story 1

- [X] T017 [P] [US1] Viết `flex-agent-service/tests/Flex.Agent.Tests/Agents/AgentAvatarPolicyTests.cs`: nhận PNG, JPG, WebP theo byte đầu; nhận đúng 2 MB; từ chối quá 2 MB, base64 hỏng và file giả định dạng
- [X] T018 [P] [US1] Viết `flex-agent-service/tests/Flex.Agent.Tests/Agents/CreateAgentTests.cs`: lưu đủ trường; luôn `inactive` kể cả client gửi `status`; từ chối thiếu tên, nhóm, chỉ dẫn (gồm HTML rỗng), tên trùng; độ dài tối đa 100, 500, 10.000; không ảnh thì đọc ảnh trả 404 `AGENT_AVATAR_NOT_FOUND`
- [X] T019 [P] [US1] Cập nhật ca tạo Agent trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.spec.ts`: gửi đủ trường, không gửi `status`, không gửi khi thiếu nhóm, lưu lỗi thì giữ form và không báo thành công, bấm hai lần chỉ gửi một yêu cầu

### Implementation cho User Story 1

- [X] T020 [P] [US1] Tạo `flex-agent-service/src/Flex.Agent.Application/Agents/AgentAvatarPolicy.cs` giải mã base64, xác định định dạng từ byte đầu, giới hạn 2.097.152 byte
- [X] T021 [US1] Lưu thông tin và ảnh trong một lần commit, kiểm tra nhóm và chỉ dẫn, đặt trạng thái `inactive`, ghi log `agent.created` (AgentId, UserId) trong `flex-agent-service/src/Flex.Agent.Application/Agents/Commands/CreateAgent/CreateAgentCommand.cs`; bỏ `Status`, thêm trường mới và giới hạn độ dài trong `flex-agent-service/src/Flex.Agent.Api/DTOs/CreateAgentRequestDto.cs` (phụ thuộc T020)
- [X] T022 [US1] Tạo `flex-agent-service/src/Flex.Agent.Application/Agents/Queries/GetAgentAvatar/GetAgentAvatarQuery.cs`; thêm phương thức đọc ảnh vào `flex-agent-service/src/Flex.Agent.Application/Abstractions/Persistence/IAgentRepository.cs` và `flex-agent-service/src/Flex.Agent.Infrastructures/Repositories/AgentRepository.cs`
- [X] T023 [US1] Sửa action POST và thêm `GET {id}/avatar` (kèm `nosniff`, `Cache-Control: private, no-cache`) với các mã lỗi trong contract tại `flex-agent-service/src/Flex.Agent.Api/Controllers/AgentsController.cs` (phụ thuộc T021, T022)
- [X] T024 [US1] Thêm hàm tải ảnh dạng blob vào `flex-microfrontend/src/app/features/agent-catalog/services/agent.service.ts`; tạo component `flex-microfrontend/src/app/features/agent-catalog/components/agent-avatar/agent-avatar.component.ts` hiển thị ảnh hoặc ảnh mặc định, thu hồi object URL khi hủy, và khai báo trong `flex-microfrontend/src/app/features/agent-catalog/agent-catalog.module.ts`
- [X] T025 [US1] Thêm ô chọn nhóm, lỗi tại từng trường và giới hạn ảnh vào `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/steps/agent-step-general/agent-step-general.component.html` và file `.ts` cùng tên; chỉ dẫn chỉ hiển thị qua CKEditor, kể cả chế độ xem
- [X] T026 [US1] Trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.ts` và `.html`: gửi đủ trường khi tạo, nạp lại đủ trường khi mở, dùng `app-agent-avatar`, để trống chỉ dẫn khi Agent cũ chưa có, bỏ nút "Lưu nháp" và `onSaveDraft` (phụ thuộc T024, T025)

**Definition of Done (US1)**: T017, T018, T019 pass; Independent Test pass; luồng tạo trước rồi mới mở bước cấu hình không đổi.

---

## Phase 4: User Story 2 - Xem và sửa Agent (Priority: P1)

**Goal**: Một trang chi tiết duy nhất để xem và sửa, lưu không làm đổi trạng thái.  
**Independent Test**: Với Agent ở mỗi trạng thái, sửa chỉ dẫn rồi lưu; nội dung mới được giữ, thời điểm cập nhật đổi, trạng thái không đổi.

### Tests cho User Story 2

- [X] T027 [P] [US2] Viết `flex-agent-service/tests/Flex.Agent.Tests/Agents/UpdateAgentTests.cs`: sửa ở cả ba trạng thái giữ nguyên trạng thái dù client gửi `status`; không gửi ảnh thì giữ ảnh cũ; Agent cũ thiếu nhóm hoặc chỉ dẫn phải bổ sung mới lưu được; tên trùng trả 409; Agent không còn trả 404
- [X] T028 [P] [US2] Viết `flex-microfrontend/src/app/features/agent-catalog/guards/unsaved-agent-changes.guard.spec.ts` cho ba tình huống: form sạch, xác nhận bỏ, ở lại
- [X] T029 [P] [US2] Cập nhật ca xem và sửa trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.spec.ts`: không gửi `status`, đúng nhãn nút lưu theo trạng thái, lưu lỗi giữ nguyên nội dung

### Implementation cho User Story 2

- [X] T030 [US2] Dùng `UpdateProfile`, thay ảnh khi có ảnh mới, ghi log `agent.updated` trong `flex-agent-service/src/Flex.Agent.Application/Agents/Commands/UpdateAgent/UpdateAgentCommand.cs`; bỏ `Status` và thêm trường mới trong `flex-agent-service/src/Flex.Agent.Api/DTOs/UpdateAgentRequestDto.cs`; xóa `Agent.Update` cũ trong `flex-agent-service/src/Flex.Agent.Domain/Agents/Agent.cs`
- [X] T031 [US2] Sửa action PUT theo contract trong `flex-agent-service/src/Flex.Agent.Api/Controllers/AgentsController.cs` (phụ thuộc T030)
- [X] T032 [US2] Sửa luồng lưu trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.ts` và `.html`: gửi đủ trường, không gửi trạng thái; nút "Lưu và tiếp tục" khi chưa phát hành, "Lưu" cho hai trạng thái còn lại; bỏ "Lưu và phát hành lại"
- [X] T033 [US2] Tạo `flex-microfrontend/src/app/features/agent-catalog/guards/unsaved-agent-changes.guard.ts` dùng lại modal xác nhận hiện có, gắn `canDeactivate` cho bốn route Agent trong `flex-microfrontend/src/app/app-routing.module.ts`, thêm `beforeunload` vào `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.ts` (phụ thuộc T032)
- [X] T034 [US2] Cho mọi nút Sửa trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-list/agent-list.component.ts` và `.html` mở `/agents/:id/edit`; xóa thư mục `flex-microfrontend/src/app/features/agent-catalog/components/agent-form-modal/` và khai báo của nó trong `flex-microfrontend/src/app/features/agent-catalog/agent-catalog.module.ts`

**Definition of Done (US2)**: T027, T028, T029 pass; Independent Test pass; không còn tham chiếu tới `agent-form-modal`.

---

## Phase 5: User Story 4 - Ngừng, kích hoạt lại và xóa Agent (Priority: P1)

**Goal**: Ngừng và kích hoạt lại được Agent; chỉ xóa được Agent chưa phát hành.  
**Independent Test**: Thử phát hành, ngừng, kích hoạt lại, xóa trên Agent ở cả ba trạng thái; chỉ các chuyển đổi ở §8 của spec thành công.

### Tests cho User Story 4

- [X] T035 [P] [US4] Viết `flex-agent-service/tests/Flex.Agent.Tests/Agents/AgentLifecycleTests.cs`: mọi tổ hợp trạng thái và thao tác; không đường nào về `inactive`; phát hành hoặc kích hoạt lại khi thiếu nhóm hoặc chỉ dẫn trả `AGENT_INCOMPLETE`; xóa `active`, `suspended` bị từ chối; trạng thái đổi giữa lúc đọc và ghi trả `AGENT_STATUS_CONFLICT` kèm trạng thái hiện tại
- [X] T036 [P] [US4] Viết `flex-microfrontend/src/app/features/agent-catalog/components/agent-list/agent-list.component.spec.ts`: thao tác hiển thị đúng theo từng trạng thái, không có Xóa ở Agent đã phát hành hoặc ngừng hoạt động, ngừng và xóa chỉ gọi API sau xác nhận

### Implementation cho User Story 4

- [X] T037 [US4] Thêm `Publish`, `Deactivate`, `Reactivate`, `CanDelete` vào `flex-agent-service/src/Flex.Agent.Domain/Agents/Agent.cs`; tạo `flex-agent-service/src/Flex.Agent.Application/Agents/AgentStatusConflictException.cs` và chuyển lỗi concurrency thành exception này trong `flex-agent-service/src/Flex.Agent.Infrastructures/Repositories/UnitOfWork.cs`
- [X] T038 [US4] Tạo `flex-agent-service/src/Flex.Agent.Application/Agents/Commands/ChangeAgentStatus/ChangeAgentStatusCommand.cs` cho ba thao tác, ghi log `agent.status.changed` (trạng thái trước, sau) và `agent.status.conflict`; kiểm tra `CanDelete`, ghi log `agent.deleted` trong `flex-agent-service/src/Flex.Agent.Application/Agents/Commands/DeleteAgent/DeleteAgentCommand.cs` (phụ thuộc T037)
- [X] T039 [US4] Thêm `POST {id}/publish`, `deactivate`, `reactivate` và mã lỗi 409 cho DELETE trong `flex-agent-service/src/Flex.Agent.Api/Controllers/AgentsController.cs` (phụ thuộc T038)
- [X] T040 [US4] Thêm ba hàm đổi trạng thái vào `flex-microfrontend/src/app/features/agent-catalog/services/agent.service.ts`; tạo `flex-microfrontend/src/app/features/agent-catalog/components/agent-deactivate-confirm-modal/agent-deactivate-confirm-modal.component.ts` (kèm `.html`, `.scss`) nêu tên Agent và cảnh báo chưa ngắt các kênh đã kết nối; khai báo trong `flex-microfrontend/src/app/features/agent-catalog/agent-catalog.module.ts`
- [X] T041 [US4] Đặt thao tác theo trạng thái và nhãn dùng chung vào `flex-microfrontend/src/app/features/agent-catalog/components/agent-list/agent-list.component.ts` và `.html`; dùng nhãn chung, nêu tên và hậu quả trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-delete-confirm-modal/agent-delete-confirm-modal.component.ts`; tải lại danh sách khi bị từ chối do trạng thái đổi (phụ thuộc T040)
- [X] T042 [US4] Thêm nút Phát hành, Ngừng hoạt động, Kích hoạt lại (khóa khi còn thay đổi chưa lưu) và nhãn trạng thái dùng chung vào `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.ts` và `.html`; bổ sung ca tương ứng vào file `.spec.ts` cùng tên (phụ thuộc T040)

**Definition of Done (US4)**: T035, T036 pass; Independent Test pass; danh sách và trang chi tiết hiện cùng nhãn.

---

## Phase 6: User Story 3 - Tìm và lọc Agent (Priority: P2)

**Goal**: Thu hẹp danh sách theo nhóm, trạng thái và từ khóa.  
**Independent Test**: Có Agent ở nhiều nhóm và trạng thái, kết hợp ba bộ lọc; chỉ Agent thỏa mọi điều kiện hiện ra.

### Tests cho User Story 3

- [X] T043 [P] [US3] Viết `flex-agent-service/tests/Flex.Agent.Tests/Agents/GetAgentsTests.cs`: danh sách có `category`, `avatarUpdatedAt`; không có `instructions`; Agent cũ có `category` là `null`
- [X] T044 [P] [US3] Bổ sung ca lọc vào `flex-microfrontend/src/app/features/agent-catalog/components/agent-list/agent-list.component.spec.ts`: ba điều kiện kết hợp, lọc không có kết quả hiện cách xóa bộ lọc, danh mục trống hiện hướng dẫn tạo, đổi tên không đổi nhóm

### Implementation cho User Story 3

- [X] T045 [US3] Tạo `flex-agent-service/src/Flex.Agent.Application/Agents/AgentSummary.cs`; truy vấn chiếu trong `flex-agent-service/src/Flex.Agent.Infrastructures/Repositories/AgentRepository.cs` và dùng tại `flex-agent-service/src/Flex.Agent.Application/Agents/Queries/GetAgents/GetAgentsQuery.cs`, không tải chỉ dẫn và nội dung ảnh
- [X] T046 [US3] Tạo `flex-agent-service/src/Flex.Agent.Api/DTOs/AgentSummaryDto.cs`, ánh xạ trong `flex-agent-service/src/Flex.Agent.Api/Mappers/AgentMapper.cs` và trả từ action GET danh sách của `flex-agent-service/src/Flex.Agent.Api/Controllers/AgentsController.cs` (phụ thuộc T045)
- [X] T047 [US3] Thêm lọc nhóm (gồm "Chưa phân nhóm") và trạng thái, kết hợp từ khóa theo tên hoặc vai trò, nút xóa bộ lọc, `app-agent-avatar` vào `flex-microfrontend/src/app/features/agent-catalog/components/agent-list/agent-list.component.ts` và `.html`; bỏ `getAgentCategory` và cấu hình đoán nhóm trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-list/agent-list.config.ts`

**Definition of Done (US3)**: T043, T044 pass; Independent Test pass; không còn code đoán nhóm.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T048 [P] Viết `flex-agent-service/tests/Flex.Agent.Tests/Agents/AgentAuthorizationTests.cs` dùng `WebApplicationFactory`: mọi endpoint trong `contracts/agents-api.md`, gồm ảnh, trả 401 khi không có token
- [X] T049 [P] Thêm nhóm Agents với chín endpoint vào `flex.postman_collection.json`, dùng biến cho token và địa chỉ
- [X] T050 [P] Cập nhật dòng `agentdb` và `flex_core` trong `core/architecture/system-map.md`: bảng Agent thuộc `flex_core`, `agentdb` là nguồn cũ
- [X] T051 Chạy toàn bộ mục 1 và 2 của `specs/000058-agent-management/quickstart.md`: migration, `dotnet build`, `dotnet test`, `ng test`, `ng build` đều thành công (phụ thuộc T048) [Kết quả 2026-12-28: đạt; riêng `npm test` 74/75, ca "Đổi tên baseline…" cũng lỗi trên bản clone sạch]
- [X] T052 Trên PostgreSQL cục bộ, chạy 13 kịch bản mục 3 và trùng tên đồng thời ở mục 4 của `specs/000058-agent-management/quickstart.md`; kiểm thêm đăng nhập kênh Meta vẫn mở được, tạo Agent dưới 3 phút (SC-002), tìm một Agent trong 50 Agent dưới 15 giây (SC-003); kiểm bằng tay vì InMemory không có unique index và cần trình duyệt (phụ thuộc T051) [Kết quả 2026-12-28: đạt; SC-002 và SC-003 thao tác bằng script, chưa bấm giờ với người dùng thật]
- [X] T053 Đo mục 5 của `specs/000058-agent-management/quickstart.md` với 200 Agent: lọc và tìm kiếm trong 1 giây; kiểm log của lượt chạy có đủ sự kiện `agent.*` kèm UserId, không có chỉ dẫn, nội dung ảnh, token hay chuỗi kết nối (phụ thuộc T052) [Kết quả 2026-12-28: lọc và tìm chậm nhất 74 ms; log đủ sự kiện, không lộ dữ liệu]

---

## Phase Vận hành

- [X] T054 [OPS] Sau khi người dùng cho phép push `flex-database`, theo dõi job Jenkins `database/flex-database-deploy` triển khai release `1.0.0.2` lên dev; bằng chứng: build thành công, bước verification đạt, tag `deployed/flex_core/dev/<commit>` mới [Bằng chứng: job deploy build 20 (CI 309) verified release 1.0.0.2, tag `deployed/flex_core/dev/ff21b6f85dac`; đọc trực tiếp thấy đủ 8 bảng, 2 unique index, 3 changeset, 2026-12-28]
- [X] T055 [OPS] Đọc số dòng trong `agentdb` trên server dev bằng `SELECT count(*) FROM agents;`. Nếu có dữ liệu cần giữ, chuyển bảy bảng theo mục "Dữ liệu cũ" của `specs/000058-agent-management/data-model.md` sau khi người dùng duyệt; bằng chứng: số dòng từng bảng khớp, tên, vai trò, trạng thái, kênh của Agent mẫu giữ nguyên; hoặc ghi "không có dữ liệu" (phụ thuộc T054) [Bằng chứng: không có dữ liệu; PostgreSQL dev chỉ có `flex_core` và `postgres`, không có database hay role `agentdb`, 2026-12-28]

---

## Yêu cầu hoãn

- Không hoãn ID nào trong `spec.md`.
- Triển khai agent service lên k3s nằm ngoài phạm vi theo `plan.md`. Khi làm phải phát hành backend và frontend cùng đợt, dùng role database riêng và xem lại quyền của `flex_auth_app`.

---

## Validation Commands

- **Build**: `dotnet build Flex.Agent.sln` (tại `flex-agent-service`); `npx ng build` (tại `flex-microfrontend`)
- **Tests**: `dotnet test Flex.Agent.sln`; `npx ng test --watch=false --browsers=ChromeHeadless`; `npm test` và `npm run test:postgres` (tại `flex-database`)
- **Quickstart / Smoke check**: `specs/000058-agent-management/quickstart.md` mục 3, 4, 5

---

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR`) | Covered by Task IDs |
|---|---|
| MVP-001 | T003, T011, T014, T021, T026, T030 |
| MVP-002 | T044, T047 |
| MVP-003 | T035, T038, T039, T041, T042 |
| MVP-004 | T032, T034 |
| US-001 / AC-001, AC-002, AC-003, AC-004, AC-005 | T017, T018, T019, T021, T023, T025, T026, T052 |
| US-002 / AC-006, AC-007, AC-008, AC-009 | T027, T028, T029, T030, T032, T033, T034, T052 |
| US-003 / AC-010, AC-011, AC-012 | T043, T044, T047, T052 |
| US-004 / AC-013, AC-014, AC-015, AC-016, AC-017 | T035, T036, T038, T039, T041, T052 |
| FR-001 | T014, T018, T021, T022, T024, T026, T030 |
| FR-002, FR-003 | T018, T021, T025, T027, T030 |
| FR-004 | T017, T020, T025 |
| FR-005 | T019, T026, T029 |
| FR-006 | T026, T029, T032 |
| FR-007 | T034 |
| FR-008 | T027, T030, T032 |
| FR-009 | T028, T033 |
| FR-010 | T044, T047 |
| FR-011 | T009, T025, T044, T047 |
| FR-012 | T016, T041, T042 |
| FR-013 | T035, T037, T038, T039, T041, T042 |
| FR-014 | T012, T035, T036, T037, T038, T039, T041 |
| FR-015 | T036, T040, T041 |
| FR-016 | T040 |
| BR-001 | T003, T013, T018, T052 |
| BR-002, BR-003 | T003, T009, T016, T018, T027, T043 |
| BR-004 | T018, T021 |
| BR-005 | T035, T037 |
| SEC-001 | T048, T052 |
| SEC-002 | T025, T052 |
| NFR-001 | T045, T053 |
| NFR-002 | T003, T055 |
| SC-001 | T018, T052 |
| SC-002, SC-003 | T052 |
| SC-004 | T035, T036 |
| Audit (spec §11) | T021, T030, T038, T053 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Setup` → `Foundational` → `US1` → `US2` → `US4` → `US3` → `Polish` → `Vận hành`. Các story cùng sửa `AgentsController.cs`, trang cấu hình và danh sách, nên làm lần lượt; US3 xếp cuối vì là P2.
- **Cơ hội chạy song song (`[P]`)**:
  - Setup: T001 và T002.
  - Foundational: nhánh database (T003, T004, T005, T006, T007), nhánh backend (T009, T010) và T016.
  - Mỗi story: test backend và test frontend.
  - Polish: T048, T049, T050.
- **Tương thích**: T021 và T030 làm API không nhận client cũ, nên không phát hành riêng backend trước T026 và T032.

<!-- plan-hash: dc9d61c81b8b -->

## Phase 8: Convergence

- [X] T056 Sửa `onToggleChannel` trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.ts` để bật hoặc tắt kênh không còn báo thành công khi lựa chọn chưa được lưu; thêm test trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.spec.ts` per FR-005 (contradicts)
- [X] T057 Sửa lưu ý trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-deactivate-confirm-modal/agent-deactivate-confirm-modal.component.html`: vẫn nói rõ kênh chưa bị ngắt, bỏ lời dẫn tới nút "Ngắt kết nối" vì nút này không hiển thị được per FR-016 (partial)
- [X] T058 Xử lý hai yêu cầu cùng lưu ảnh đầu tiên của một Agent trong `flex-agent-service/src/Flex.Agent.Infrastructures/Repositories/UnitOfWork.cs` để lần lưu sau được giữ thay vì trả lỗi 500 do trùng `pk_agent_avatars`; kiểm chứng với PostgreSQL per spec §6 (partial)
- [X] T059 Ghi `agent.status.conflict` ở mức Warning trong `flex-agent-service/src/Flex.Agent.Application/Agents/Commands/ChangeAgentStatus/ChangeAgentStatusCommand.cs`, `flex-agent-service/src/Flex.Agent.Application/Agents/Commands/DeleteAgent/DeleteAgentCommand.cs` và `flex-agent-service/src/Flex.Agent.Application/Agents/Commands/UpdateAgent/UpdateAgentCommand.cs` per plan: Observability & Debug (contradicts)

## Phase 9: Convergence

- [X] T060 Thay công tắc kênh trong `flex-microfrontend/src/app/features/agent-catalog/components/agent-editor-wizard/steps/agent-step-publish/agent-step-publish.component.html` bằng nút mở hoặc đóng hướng dẫn kết nối, để người dùng không hiểu là lựa chọn được lưu cùng Agent; thêm test per FR-005 (partial)
- [X] T061 Chuyển lỗi khóa ngoại `fk_agent_avatars_agent` trong `flex-agent-service/src/Flex.Agent.Infrastructures/Repositories/UnitOfWork.cs` thành kết quả Agent không còn tồn tại (404) khi Agent bị xóa trong lúc lưu ảnh đầu tiên; thêm test và kiểm chứng với PostgreSQL per spec §6 (partial)
