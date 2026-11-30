# Quy trình DevOps chi tiết trong một dự án thực tế

DevOps không đơn thuần là đưa code lên server. Đây là toàn bộ quy trình từ lúc tiếp nhận yêu cầu, phát triển tính năng, kiểm tra chất lượng code, đóng gói ứng dụng, triển khai lên môi trường thực tế, đến giám sát và xử lý sự cố.

Để dễ hình dung, tôi sẽ lấy ví dụ một dự án phần mềm có kiến trúc và công nghệ như sau:

| Thành phần | Công nghệ sử dụng |
|---|---|
| Frontend | React / Angular |
| Backend | .NET / Java Spring Boot |
| Database | PostgreSQL |
| Cache | Redis |
| Source control | Git, GitHub |
| CI/CD | GitHub Actions |
| Container | Docker |
| Container Registry | GHCR |
| Infrastructure | VPS hoặc Kubernetes |
| Reverse Proxy | Nginx |
| Monitoring | Prometheus, Grafana |
| Logging | Loki |
| Quản lý công việc | Jira |

## 1. Sơ đồ tổng thể vòng đời DevOps

```mermaid
flowchart LR
    subgraph DEV["DEV - Phát triển phần mềm"]
        PLAN --> CODE --> BUILD --> TEST
    end
    subgraph OPS["OPS - Triển khai và vận hành"]
        RELEASE --> DEPLOY --> OPERATE --> MONITOR
    end
    TEST --> RELEASE
    MONITOR -->|"Continuous feedback"| PLAN
```

DevOps là một vòng lặp liên tục. Sau khi phần mềm được triển khai, dữ liệu vận hành và phản hồi người dùng sẽ quay trở lại đội phát triển để tiếp tục cải tiến hệ thống.

## 2. Sơ đồ chi tiết End-to-End DevOps Pipeline

**Giai đoạn 1 — Development**

| Bước | Nội dung |
|---|---|
| 1. Business Requirement | BA / PO tiếp nhận yêu cầu |
| 2. Jira Task | Phân tích, thiết kế, giao task |
| 3. Developer Coding | Tạo feature branch, viết code |
| 4. Git Push & Pull Request | Đẩy code lên GitHub |

**Giai đoạn 2 — Continuous Integration (CI)**

| Bước | Nội dung |
|---|---|
| 5. Trigger CI Pipeline | GitHub Actions nhận sự kiện |
| 6. Restore Dependencies | NuGet / Maven / npm install |
| 7. Build & Compile | Biên dịch source code |
| 8. Automated Testing | Unit Test, Integration Test |
| 9. Quality & Security Gate | Code quality, SAST, dependency scan |
| 10. Code Review & Merge | Approve PR và merge vào main |

**Giai đoạn 3 — Continuous Delivery (CD)**

| Bước | Nội dung |
|---|---|
| 11. Release Build | Build và kiểm thử commit đã merge |
| 12. Docker Build | Đóng gói ứng dụng thành image |
| 13. Container Security Scan | Kiểm tra lỗ hổng Docker image |
| 14. Push Docker Image | Lưu image vào Container Registry |
| 15. Deploy Development | Triển khai môi trường DEV |
| 16. Deploy Staging | Kiểm thử tích hợp và E2E |
| 17. Release Approval | Phê duyệt phát hành Production |

**Giai đoạn 4 — Deployment & Operations**

| Bước | Nội dung |
|---|---|
| 18. Deploy Production | Triển khai phiên bản đã kiểm thử |
| 19. Health Check & Smoke Test | Kiểm tra trạng thái dịch vụ |
| 20. Monitoring & Logging | Theo dõi CPU, RAM, lỗi, latency |
| 21. Incident Response | Cảnh báo, xử lý sự cố, rollback |
| 22. Continuous Feedback | Tạo task sửa lỗi hoặc cải tiến |

Sau bước 22, quay lại bước 1 và tiếp tục vòng đời phát triển.

Đây là luồng triển khai thành công (happy path). Trong thực tế, tại các bước kiểm thử, kiểm tra bảo mật và triển khai đều có cơ chế dừng pipeline nếu phát hiện lỗi.

## 3. Giai đoạn Development – Developer phát triển tính năng

Ví dụ khách hàng yêu cầu bổ sung chức năng gửi tin nhắn Instagram vào hệ thống.

```mermaid
flowchart TD
    A["Khách hàng / Product Owner"] --> B["BA phân tích yêu cầu"]
    B --> C["Tạo Task trên Jira"]
    C --> D["Developer nhận Task"]
    D --> E["Pull code mới nhất"]
    E --> F["Tạo feature/instagram"]
    F --> G["Viết code"]
    G --> H["Test tại Local"]
    H --> I{"Test thành công?"}
    I -->|Không| G
    I -->|Có| J["Git Commit"]
    J --> K["Git Push"]
    K --> L["Tạo Pull Request"]
    L --> M["Kích hoạt CI Pipeline"]
```

Developer thực hiện các câu lệnh:

```bash
git checkout main
git pull origin main

git checkout -b feature/instagram

# Phát triển và kiểm thử tính năng

git add .
git commit -m "feat: integrate instagram messaging"
git push origin feature/instagram
```

Sau khi tạo Pull Request, hệ thống CI tự động được kích hoạt. Developer không cần trực tiếp truy cập server để triển khai.

---

## 4. Giai đoạn CI – Continuous Integration

Mục đích của CI là đảm bảo code đủ chất lượng trước khi tích hợp vào nhánh chính.

```mermaid
flowchart TD
    A["Developer tạo Pull Request"] --> B["GitHub Actions Trigger"]
    B --> C["Khởi tạo CI Runner"]
    C --> D["Checkout Source Code"]
    D --> E["Restore Dependencies"]
    E --> F["Build Application"]
    F --> G{"Build thành công?"}
    G -->|Không| X["Pipeline Failed"]
    G -->|Có| H["Unit Test"]
    H --> I["Integration Test"]
    I --> J{"Test Passed?"}
    J -->|Không| X
    J -->|Có| K["SonarQube / Code Analysis"]
    K --> L["Security Scan"]
    L --> M{"Quality Gate Passed?"}
    M -->|Không| X
    M -->|Có| N["CI Passed"]
    N --> O["Code Review"]
    O --> P{"Reviewer Approve?"}
    P -->|Không| Q["Yêu cầu sửa code"]
    P -->|Có| R["Merge vào main"]
    X --> S["Thông báo Developer"]
    Q --> S
    S --> T["Sửa code và Push lại"]
    T --> B
    class X,S,Q error
    class R,N success
    classDef error fill:#fee2e2,stroke:#dc2626,color:#991b1b
    classDef success fill:#dcfce7,stroke:#16a34a,color:#166534
```

### Chi tiết các bước CI

| Bước | Hoạt động | Công cụ |
|---|---|---|
| Trigger | Phát hiện Push hoặc Pull Request | GitHub Actions |
| Checkout | Tải source code về runner | Git |
| Restore | Tải thư viện phụ thuộc | NuGet, Maven, npm |
| Build | Biên dịch ứng dụng | .NET SDK, JDK |
| Unit Test | Kiểm thử từng thành phần logic | xUnit, JUnit |
| Integration Test | Kiểm thử tương tác giữa các thành phần | Testcontainers |
| Static Analysis | Phân tích chất lượng source code | SonarQube |
| Security Scan | Kiểm tra lỗ hổng bảo mật | CodeQL, Snyk |
| Code Review | Thành viên khác kiểm tra code | GitHub PR |
| Merge | Tích hợp code vào nhánh chính | Git |

**CI Runner là gì?** Đây là máy chủ hoặc môi trường thực thi các câu lệnh trong pipeline. Nó có thể là máy do GitHub cung cấp hoặc server do doanh nghiệp tự quản lý (self-hosted runner).

CI Runner không nhất thiết là server đang chạy ứng dụng thực tế.

---

## 5. Giai đoạn Build và đóng gói Docker Image

Sau khi code được merge vào main, pipeline phát hành được kích hoạt để tạo phiên bản ứng dụng có thể triển khai.

```mermaid
flowchart TD
    A["GitHub Repository<br/>Source code trên nhánh main"] -->|Trigger pipeline| B["CI/CD Runner<br/>Checkout source, Restore packages,<br/>Build & Test, Docker Build"]
    B -->|Đóng gói ứng dụng| C["Docker Image<br/>backend:1.2.0<br/>Application + Runtime + Dependencies"]
    C -->|Security Scan → Docker Push| D["Container Registry (GHCR)<br/>backend:1.0.0 - version cũ<br/>backend:1.1.0 - version cũ<br/>backend:1.2.0 - version mới"]
```

Ví dụ với dự án .NET:

```bash
dotnet restore
dotnet build --configuration Release
dotnet test --configuration Release

docker build -t ghcr.io/company/backend:1.2.0 .

docker push ghcr.io/company/backend:1.2.0
```

Ở giai đoạn này, Docker Image đã được tạo và lưu trữ nhưng chưa nhất thiết được triển khai lên Production.

**Nguyên tắc quan trọng: Build once, deploy many.** Chỉ build một phiên bản image phát hành, sau đó sử dụng chính image đó để triển khai lên DEV, Staging và Production. Trong thực tế nên định danh image bằng digest để đảm bảo các môi trường sử dụng đúng cùng một artifact.

---

## 6. Giai đoạn CD – Continuous Delivery / Deployment

### Sơ đồ triển khai qua các môi trường

```mermaid
flowchart TD
    REG["Container Registry<br/>backend:1.2.0"] -->|Pull image| DEV
    DEV["DEVELOPMENT<br/>Frontend DEV, Backend DEV, Database DEV<br/>Developer kiểm thử chức năng"] -->|Integration Test Passed| STG
    STG["STAGING / UAT<br/>Frontend STG, Backend STG, Database STG<br/>QA kiểm thử nghiệp vụ, E2E, UAT"] -->|Test Passed + Release Approval| PROD
    PROD["PRODUCTION<br/>Frontend PROD, Backend PROD, Database PROD<br/>Người dùng sử dụng thực tế"] -->|Health Check + Monitoring| OK["Ổn định"]
```

### Vai trò của từng môi trường

| Đặc điểm | Local | DEV | Staging | Production |
|---|---|---|---|---|
| Developer coding | Có | Không | Không | Không |
| Kiểm thử chức năng | Có | Có | Có | Hạn chế |
| QA kiểm thử | Không thường xuyên | Có | Có | Hạn chế |
| Dữ liệu khách hàng thật | Không | Không | Không nên | Có |
| Tự động triển khai | Không | Có thể | Có thể | Tùy chính sách |
| Yêu cầu độ ổn định | Thấp | Trung bình | Cao | Rất cao |

Có hai khái niệm thường bị nhầm lẫn:

- **Continuous Delivery:** Hệ thống tự động chuẩn bị phiên bản sẵn sàng phát hành, nhưng có thể cần con người phê duyệt trước khi triển khai Production.
- **Continuous Deployment:** Nếu toàn bộ điều kiện kiểm tra đều đạt, hệ thống tự động triển khai Production mà không cần phê duyệt thủ công.

---

## 7. Kiến trúc hạ tầng DevOps khi triển khai trên VPS thực tế

Đây là sơ đồ thể hiện mối liên hệ giữa máy Developer, GitHub, CI/CD Runner, Container Registry và VPS chạy ứng dụng.

```mermaid
flowchart TD
    DEVL["Developer<br/>Local PC"] --> GH["GitHub<br/>Repository"]
    GH --> CI["CI/CD Runner<br/>Build & Test"]
    CI -->|Push image| REG["Container Registry<br/>GHCR / Docker Hub"]
    CI -.->|SSH deploy| VPS
    USER["End Users<br/>Browser / Mobile"] -->|HTTPS| NGINX
    REG -.->|Pull image| VPS
    subgraph VPS["PRODUCTION VPS"]
        NGINX["Nginx<br/>Reverse Proxy / TLS"]
        subgraph NET["Docker Network"]
            FE["Frontend Container<br/>React / Angular"]
            BE["Backend Container<br/>.NET / Spring Boot"]
            PG[("PostgreSQL<br/>Persistent Volume")]
            RD[("Redis<br/>Cache / Session")]
        end
        NGINX --> FE
        NGINX --> BE
        BE --> PG
        BE --> RD
        OBS["Observability & Alerting<br/>Prometheus, Grafana, Loki"]
    end
```

- Đường liền: luồng request và dữ liệu / luồng Docker Image.
- Đường đứt nét: luồng điều khiển triển khai (SSH deploy) và pull image.

Khi triển khai phiên bản mới, CI/CD Runner có thể SSH vào VPS và thực hiện:

```bash
docker compose pull
docker compose up -d --remove-orphans
```

Trong đó, file `docker-compose.yml` cần được cấu hình sử dụng phiên bản image mới.

VPS không cần chứa toàn bộ source code và cũng không cần build lại ứng dụng. Nó chỉ cần tải Docker Image, cấu hình môi trường và khởi chạy container.

Database phải có cơ chế lưu trữ persistent volume hoặc dịch vụ database riêng biệt, kèm theo backup ngoài VPS để tránh mất dữ liệu khi server gặp sự cố.

---

## 8. Giai đoạn triển khai Production và Rollback

Một hệ thống DevOps thực tế không chỉ quan tâm đến triển khai thành công mà còn phải có phương án khôi phục khi triển khai thất bại.

```mermaid
flowchart TD
    A["Production đang chạy v1.1.0"] --> B["Release v1.2.0"]
    B --> C["Kiểm tra khả năng phục hồi DB"]
    C --> D["Compatible Database Migration"]
    D --> E{"Migration thành công?"}
    E -->|Không| X["Dừng Release - xử lý sự cố"]
    E -->|Có| F["Deploy Container v1.2.0"]
    F --> G["Health Check"]
    G --> H{"Container Healthy?"}
    H -->|Không| R["Rollback Application"]
    H -->|Có| I["Smoke Test"]
    I --> J{"Smoke Test Passed?"}
    J -->|Không| R
    J -->|Có| K["Theo dõi Error Rate và Latency"]
    K --> L{"Hệ thống ổn định?"}
    L -->|Không| R
    L -->|Có| M["Release Successful"]
    R --> N["Khôi phục Image v1.1.0"]
    N --> O["Xác minh hệ thống phục hồi"]
    O --> P["Thông báo Team và tạo Bug Task"]
    class M success
    class R,X,P error
    classDef success fill:#dcfce7,stroke:#16a34a,color:#166534
    classDef error fill:#fee2e2,stroke:#dc2626,color:#991b1b
```

### Các chiến lược Deployment thực tế

**1. Recreate Deployment**

```text
Version 1 → [Downtime] → Version 2
```

Dừng phiên bản cũ rồi khởi động phiên bản mới. Đơn giản, phù hợp với hệ thống nhỏ. Có thời gian gián đoạn.

**2. Rolling Deployment**

```text
Bước 1: V1 V1 V1
Bước 2: V2 V1 V1
Bước 3: V2 V2 V1
Bước 4: V2 V2 V2
```

Thay thế lần lượt từng instance để giảm gián đoạn dịch vụ. Thường sử dụng với Kubernetes.

**3. Blue-Green Deployment**

```text
              Load Balancer
               /          \
  Blue - V1 (đang hoạt động)   Green - V2 (sẵn sàng chuyển đổi)
```

Chạy song song hai phiên bản, kiểm thử phiên bản mới trước khi chuyển traffic.

**4. Canary Deployment**

```text
Bước 1:  95% Version cũ |  5% Version mới
Bước 2:  75% Version cũ | 25% Version mới
Bước 3:  50% Version cũ | 50% Version mới
Bước 4:   0% Version cũ | 100% Version mới
```

Chuyển dần một tỷ lệ người dùng sang phiên bản mới và theo dõi lỗi trước khi phát hành toàn bộ.

Lưu ý: Rollback Docker Image tương đối đơn giản, nhưng rollback database phức tạp hơn rất nhiều. Database migration nên được thiết kế tương thích ngược, ưu tiên mô hình Expand-Contract để phiên bản cũ và mới có thể cùng hoạt động trong quá trình phát hành.

---

## 9. Giai đoạn Monitoring và Incident Response

Sau khi triển khai, hệ thống DevOps vẫn tiếp tục hoạt động 24/7.

```mermaid
flowchart TD
    A["Production System"] --> B["Metrics"]
    A --> C["Logs"]
    A --> D["Distributed Traces"]
    B --> E["Prometheus"]
    C --> F["Loki / ELK"]
    D --> G["OpenTelemetry / Tempo"]
    E --> H["Grafana"]
    F --> H
    G --> H
    H --> I{"Phát hiện bất thường?"}
    I -->|Không| J["Tiếp tục giám sát"]
    J --> A
    I -->|Có| K["Alertmanager"]
    K --> L["Slack / Teams / Email"]
    L --> M["Developer / DevOps / SRE"]
    M --> N["Phân tích nguyên nhân"]
    N --> O["Rollback / Scale / Hotfix"]
    O --> P["Postmortem & Jira Task"]
    P --> Q["Quay lại Development"]
```

**Production Monitoring Dashboard** (dữ liệu minh họa hệ thống đang hoạt động, trạng thái Healthy)

| Chỉ số | Giá trị |
|---|---|
| CPU Usage | 32% |
| RAM Usage | 58% |
| Disk Usage | 71% |
| HTTP Success Rate | 99.8% |
| Uptime | 99.99% |
| Error rate | 0.2% |
| Containers | 4/4 |

API Response Time, p95 latency (ms), dữ liệu minh họa:

| Thời điểm | 08:00 | 08:30 | 09:00 | 09:30 | 10:00 | 10:30 | 11:00 | 11:30 |
|---|---|---|---|---|---|---|---|---|
| Latency (ms) | 110 | 130 | 105 | 170 | 245 | 160 | 140 | 125 |

Monitoring cần theo dõi cả hạ tầng lẫn nghiệp vụ ứng dụng: CPU, RAM, Disk, request rate, error rate, response time, database connection pool, message queue backlog và các lỗi tích hợp dịch vụ bên thứ ba.

---

## 10. Ai chịu trách nhiệm trong từng giai đoạn?

| Công việc | Người chịu trách nhiệm chính |
|---|---|
| Tiếp nhận yêu cầu | PO / BA |
| Thiết kế hệ thống | Solution Architect / Tech Lead |
| Phát triển chức năng | Developer |
| Unit Test | Developer |
| Code Review | Developer / Tech Lead |
| Xây dựng CI/CD Pipeline | DevOps Engineer |
| Kiểm thử nghiệp vụ | QA / Tester |
| Quản lý hạ tầng | DevOps Engineer |
| Phê duyệt Production | Release Manager / Tech Lead |
| Monitoring | DevOps / SRE |
| Xử lý lỗi ứng dụng | Developer |
| Xử lý sự cố hạ tầng | DevOps / SRE |
| Bảo mật | Security Engineer / DevSecOps |

DevOps là phương pháp phối hợp giữa các bộ phận, không phải toàn bộ công việc trong quy trình đều do DevOps Engineer thực hiện.

## 11. Đề xuất bộ công nghệ DevOps theo quy mô dự án

| Thành phần | Dự án nhỏ | Dự án doanh nghiệp |
|---|---|---|
| Source control | GitHub | GitHub / GitLab |
| CI/CD | GitHub Actions | GitLab CI / Jenkins / GitHub Actions |
| Container | Docker Compose | Kubernetes |
| Server | VPS | Cloud / Kubernetes Cluster |
| Infrastructure as Code | Ansible | Terraform + Ansible |
| Deployment | SSH + Docker | Argo CD / Helm |
| Secret Management | Protected CI Secrets | Vault / Cloud Secret Manager |
| Monitoring | Prometheus + Grafana | Prometheus + Grafana |
| Logging | Loki | Loki / ELK |
| Tracing | OpenTelemetry | OpenTelemetry + Tempo |
| Rollback | Docker Image version | Rolling / Blue-Green / Canary |
| Database | PostgreSQL + Backup | Managed DB / HA Cluster |

Với một dự án nhỏ hoặc vừa, tôi đề xuất bắt đầu bằng kiến trúc sau, thay vì triển khai Kubernetes ngay từ đầu:

```mermaid
flowchart TD
    A["Developer<br/>Phát triển source code"] --> B["GitHub<br/>Quản lý source code và Pull Request"]
    B --> C["GitHub Actions<br/>Tự động Build, Test, Scan"]
    C --> D["GitHub Container Registry<br/>Lưu trữ Docker Image"]
    D --> E["VPS + Docker Compose<br/>Tự động triển khai ứng dụng"]
    E --> F["Nginx + SSL<br/>Public API và Frontend"]
    F --> G["Prometheus + Grafana + Loki<br/>Monitoring, Logging, Alerting"]
```

Kiến trúc này đủ để xây dựng một quy trình DevOps thực tế với chi phí hạ tầng tương đối thấp, tự động hóa được CI/CD, quản lý phiên bản, triển khai, giám sát và rollback mà chưa cần đến sự phức tạp của Kubernetes.

Toàn bộ sơ đồ trên là kiến trúc tham chiếu tôi lựa chọn để minh họa, không bắt buộc dự án nào cũng phải sử dụng tất cả công cụ hoặc trải qua đủ 22 bước. Có thể tăng giảm các bước dựa trên quy mô, ngân sách và yêu cầu về tính sẵn sàng của hệ thống.
