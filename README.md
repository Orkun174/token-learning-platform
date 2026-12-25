# token-learning-platform

**paresedu** is a peer-to-peer learning platform where students teach and learn from each other. Learners pay with tokens. The platform holds the tokens until the lesson is completed, then releases them to the educator, so both sides are protected. A suggested price is calculated from similar lessons.

This is the SENG 321 Team 6 project. To run it without a GitHub OAuth App, use the demo mode:

```sh
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build
```

Then open <https://localhost>, accept the warning for the self-signed certificate and select **Demo Pupil**, **Demo Educator** or **Demo Admin**. The normal start is `docker compose up -d`. It signs users in with GitHub and needs the OAuth App settings of the [operations runbook](docs/operations.md). Documentation is in [docs/](docs/README.md).

The Turkish section below describes the team's development workflow.


SENG 321 - Token Learning Platform (Geliştirici İş Akışı Rehberi)



Bu doküman, projenin TEK geçerli çalışma kural setidir. Ekipteki herkesin kod yazarken, commit atarken ve görev teslim ederken aşağıdaki 5 adımı eksiksiz uygulaması zorunludur. Kurallara uymayan kodlar (Pull Request'ler) incelenmeden reddedilecektir.



ADIM 1: Görev Alma ve Numarasını Öğrenme (GitHub Projects)

Hiçbir kod veya doküman, bir GitHub Görevi (Issue) olmadan yazılamaz.

1\. GitHub repomuzdaki üst menüden Projects sekmesine girin.

2\. Güncel sprintin tahtasını açın (şu an: [`Sprint 3 - Token Learning Platform`](https://github.com/users/Orkun174/projects/3)).

3\. Adınıza atanmış görevi bulun ve Todo kolonundan In Progress kolonuna sürükleyin.

4\. ÇOK ÖNEMLİ: Görevinizin başlığına tıklayın. Açılan pencerede başlığın hemen yanında bir numara göreceksiniz (Örn: `#3`, `#5`). Bu numara sizin Issue (Görev) numaranızdır ve commit atarken bunu kullanmak zorundasınız.



ADIM 2: Çalışma Dalı (Branch) Açma

Projede Git-Flow mimarisi kullanılmaktadır.

⛔ YASAK: `main` veya `develop` dalına doğrudan kod göndermek (push atmak) sistem tarafından engellenmiştir.

✅ DOĞRU: Her iş, güncel `develop` dalından türetilmiş bir `feature/` dalında yapılmalıdır.



Terminal Komutları (Sırasıyla Yazın):

1. Geliştirme dalına geçin
git checkout develop

2. En güncel kodları bilgisayarınıza çekin
git pull origin develop

3. Kendi göreviniz için yeni bir dal açın (USXX ve kısa ad)
git checkout -b feature/USXX-kisa-aciklama
(Örnek doğru dal adı: git checkout -b feature/US03-frontend-auth)

Sprint teslimleri için dal adında sprint ve teslim kodunu kullanın: `feature/S3-DX-kisa-aciklama`
(Örnek: git checkout -b feature/S3-D2-ci-pipeline). `USXX` kalıbı product backlog'daki user story'ler (US-01 … US-21) için kullanılır.


ADIM 3: ZORUNLU FORMAT (Conventional Commits)

Yaptığınız işi kaydederken rastgele veya Türkçe mesajlar ("hata çözüldü", "update", "kod eklendi" vb.) YAZILAMAZ. Her commit, adım 1'de bulduğunuz Görev Numarası ile bitmek zorundadır.

Zorunlu Commit Formatı: tip: ingilizce kısa açıklama (Closes #GörevNumarası)

Kullanılması Gereken Tipler (Types):



feat: Yeni bir kod/özellik eklendiğinde kullanılır.
(Örnek: feat: add user login API (Closes #3))


fix: Bir hata çözüldüğünde kullanılır.
(Örnek: fix: resolve token calculation bug (Closes #5))


docs: Sadece dokümantasyon, README veya SRS yazıldığında kullanılır.
(Örnek: docs: update SRS document (Closes #4))


test: Postman veya kod testleri eklendiğinde kullanılır.
(Örnek: test: add auth API tests (Closes #7))


refactor: Mevcut kodun çalışmasını değiştirmeden yapısı iyileştirildiğinde kullanılır.
(Örnek: refactor: clean up database schema (Closes #2))

(Kritik Uyarı: Commit mesajının sonuna (Closes #X) yazmazsanız, kodunuz birleştiğinde proje tahtasındaki göreviniz otomatik kapanmaz ve havada kalır.)


ADIM 4: Kodu Sisteme Gönderme (Push)

İşinizi bitirdiğinizde ve kurala uygun commit attığınızda, kodunuzu GitHub'daki kendi dalınıza göndermelisiniz:


1. Değişen tüm dosyaları ekleyin
git add .

2. Kurallara uygun commit mesajınızı yazın
git commit -m "feat: detaylı açıklama (Closes #X)"

3. Kodunuzu KENDİ DALINIZA (feature/...) pushlayın
git push origin feature/USXX-kisa-aciklama



ADIM 5: Teslimat ve Onay (Pull Request - PR)


Kodu pushlamak işin bittiği anlamına gelmez. Yazdığınız kodun ana projeye (develop dalına) birleşmesi (Merge) gerekir.


-GitHub reposuna tarayıcıdan girin.
-Ana ekranda beliren sarı/yeşil renkli "Compare & pull request" butonuna basın.
-Yönlendirmenin doğru olduğundan emin olun:
-base: develop
-compare: feature/sizin-daliniz
-PR Başlığına yine commit mesajınızdaki gibi net bir açıklama yazın (Örn: feat: Add frontend auth system).
-PR açıklamasını otomatik gelen şablona göre doldurun (bağlı issue, ne değişti, kontrol listesi).
-Create pull request butonuna basın.
-Takımdan birinin (QA Engineer, DevOps, Scrum Master veya Lead) kodunuzu inceleyip Approve (Onay) vermesini bekleyin. Onay almayan kodlar sisteme dahil edilmez.



ADIM 6: Birleştirme (Merge) ve Dokümanlar


-PR'lar "Squash and merge" ile birleştirilir. Böylece bir PR'daki tüm commitler develop dalında tek ve temiz bir commit olur.
-Zorunlu CI kontrollerinden (OpenAPI, doküman, API, Web ve Docker) biri bile geçmeyen PR birleştirilmez. Unit test coverage'ı %50'nin altına düşerse API ve Web kontrolleri başarısız olur.
-Geçmiş yeniden yazılmaz: main ve develop dallarına force-push yapılmaz.
-Sprint teslimat dokümanları docs/ klasörüne eklenir ve docs/README.md içindeki tabloya link verilir.
-Sprint sonunda develop → main PR'ı açılır ve main üzerinde sprint etiketi (örn: sprint-1) atılır.




## Projeyi Çalıştırma

Gereksinimler: Node.js 24 LTS ve Docker (Compose v2).

**Tüm platform tek komutla (Docker):**

```bash
cp .env.example .env
docker compose up -d                  # https://localhost (self-signed sertifika)
docker compose --profile dev up -d    # + Mailpit e-posta kutusu: http://localhost:8025
docker compose down                   # -v eklenirse veritabanı da silinir
```

**Geliştirme (Docker olmadan):**

```bash
cd backend && npm ci && npm run start:dev   # API: http://localhost:3000/api
cd web && npm ci && npm run dev             # Web: http://localhost:5173 (/api isteklerini 3000'e yönlendirir)
```

**Test ve coverage (PR açmadan önce):**

```bash
npm run lint && npm run test:cov   # backend/ veya web/ içinde; coverage %50'nin altındaysa başarısız olur
```

Yeni bir modül `backend/src/<modül>/` altına, testi (`*.spec.ts`) kodun yanına eklenir. Kurulum ayrıntıları: [docs/architecture/deployment.md](docs/architecture/deployment.md).
