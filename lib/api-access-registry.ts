import type { Permission } from "./access-policy"

// Target business fields, not runtime validators. Path parameters are in the key.
type Operation = readonly [permission: Permission, input: string, output: string]
const none = "-"
const ok = "success"
const settings = "siteName siteDescription phone email address telegram vk maintenanceMode analyticsEnabled quiz_mode quiz_url working_hours{monday_friday saturday sunday} logoType logoImageUrl logoText logoShow"
const adminSettings = settings + " adminEmail"
const header = "ctaText menuItems[]{id title href show type children[]:HeaderMenuItem}"
const hero = "badge{text show} title{text highlightText} description button{text show} features[]{id title description icon color show} background{image overlay} layout{alignment maxWidth marginLeft marginTop marginBottom paddingX}"
const visibility = "sectionKey{desktop mobile}"
const calculator = "services{serviceKey{price description}} multipliers{taxSystems employees}"
const adminCalculator = "services[]{id service_name base_price description is_active} multipliers{tax_systems[] employees[]}:{id key value label is_active}"
const section = "id title key description icon status updated"
const review = "id name company rating text source created_at"
const submission = "name company email phone rating text"
const edit = submission + " source is_published is_featured admin_notes"
const internal = "id created_at " + edit
const video = "name company rating text video_url"
const adminVideo = "id created_at is_published " + video
const checklist = "id name file_url quiz_result is_active"
const campaign = "id subject content scheduled_at status created_at sent_at"
const profile = "name phone question files"
const diagnostic = ["diagnostics.read", none, "configured status count"] as const
const schema = ["maintenance.execute", none, ok] as const

const team = "members[]{name position skills photo order visible}"
export const operations = {
  "GET /api/admin/team": ["cms.read", none, team],
  "PUT /api/admin/team": ["cms.publish", team, team],
  "GET /api/team": ["public.read", none, "members[]{name position skills photo}"],
  "GET /api/admin/news": ["cms.read", none, "revision posts[]{draft live}"],
  "POST /api/admin/news": ["cms.publish", "revision action post{slug title summary topic body source service}", "revision posts[]{draft live}"],
  "GET /api/news": ["public.read", none, "posts[]{slug title summary topic publishedAt}"],
  "GET /blog/rss.xml": ["public.read", none, "published news RSS"],
  "GET /api/admin/pricing": ["public.read", none, "plans[]{id group name price period description features is_popular}"],
  "GET /api/calculator/config": ["public.read", none, calculator],
  "GET /api/header-config": ["public.read", none, header],
  "GET /api/homepage": ["public.read", none, hero],
  "GET /api/homepage-sections": ["public.read", none, visibility],
  "GET /api/maintenance": ["public.read", none, "maintenanceMode"],
  "GET /api/settings": ["public.read", none, settings + " header{logo{show type imageUrl text}}"],
  "GET /api/version": ["public.read", none, "version"],
  "GET /api/cookie-consent": ["public.read", none, "message version"],
  "POST /api/cookie-consent": ["public.submit", "essential analytics marketing version", ok],
  "POST /api/coupons": ["public.submit", "phone business_type", "success coupon{code discount}"],
  "PUT /api/coupons": ["public.submit", "code", ok],
  "GET /api/coupons/check": ["public.read", "code", "valid discount"],
  "POST /api/get-checklist": ["public.read", none, "checklist{name file_url}"],
  "POST /api/newsletter": ["public.submit", "email", ok],
  "GET /api/local-reviews": ["public.read", "limit", review],
  "GET /api/random-reviews": ["public.read", "limit", review],
  "GET /api/reviews": ["public.read", "featured limit source", review],
  "POST /api/reviews": ["public.submit", submission, ok],
  "GET /api/reviews/[id]": ["public.read", none, review],
  "GET /api/reviews-aggregator": ["public.read", none, review],
  "GET /api/video-reviews": ["public.read", "limit random", "id " + video],
  "GET /api/yandex-reviews": ["public.read", none, review],
  "GET /api/uploads/[...path]": ["public.read", none, "publishedFile"],
  "GET /videos/[filename]": ["public.read", none, "publishedFile"],
  "POST /api/integrations/amocrm/lead": ["public.submit", "name phone businessType coupon answers", ok],
  "POST /api/quiz-lead": ["public.submit", "email phone site raw_quiz_answers quizData lead{name tax_regime monthly_revenue employees_count city utm_source utm_medium utm_campaign utm_content utm_term}", ok],
  "POST /api/verify-recaptcha": ["public.submit", "token", ok],

  "GET /api/user/profile": ["profile.self.read", none, "email avatar_url " + profile],
  "POST /api/user/profile": ["profile.self.write", profile, "email avatar_url " + profile],
  "POST /api/admin/auth/login": ["session.login", "username password", ok],
  "POST /api/admin/auth/verify": ["session.verify", none, "valid user{username role}"],
  "POST /api/admin/auth/logout": ["session.logout", none, none],
  "POST /api/newsletter/scheduled": ["scheduler.execute", none, "success processed failed"],

  "GET /api/admin/calculator": ["calculator.read", none, adminCalculator],
  "PUT /api/admin/calculator": ["calculator.write", adminCalculator, ok],
  "PUT /api/calculator/config": ["calculator.write", calculator, ok],
  "GET /api/admin/content": ["cms.read", none, section],
  "POST /api/admin/content": ["cms.publish", "action sectionId", "success section{" + section + "}"],
  "GET /api/admin/header-config": ["cms.read", none, header],
  "PUT /api/admin/header-config": ["cms.write", "ctaText", ok],
  "GET /api/admin/homepage": ["cms.read", none, hero],
  "PUT /api/admin/homepage": ["cms.write", hero, ok],
  "GET /api/admin/policy": ["cms.read", none, "text"],
  "PUT /api/admin/policy": ["cms.write", "text", "ok"],
  "GET /api/admin/pricing/manage": ["pricing.read", none, "plans[]{id group name price period description features is_popular is_active}"],
  "PUT /api/admin/pricing": ["pricing.write", "plans[]{id group name price period description features is_popular is_active}", ok],
  "GET /api/admin/settings": ["settings.read", none, adminSettings],
  "PUT /api/admin/settings": ["settings.write", adminSettings, ok],
  "POST /api/admin/settings": ["settings.write", adminSettings, ok],
  "POST /api/admin/visibility": ["cms.publish", visibility, ok],

  "GET /api/admin/checklists": ["checklists.read", none, checklist],
  "POST /api/admin/checklists": ["checklists.manage", "name file_url quiz_result", checklist],
  "PATCH /api/admin/checklists/[id]": ["checklists.manage", "quiz_result", checklist],
  "DELETE /api/admin/checklists/[id]": ["checklists.delete", none, ok],
  "GET /api/admin/checklists/active": ["checklists.read", none, checklist],
  "PUT /api/admin/checklists/set-active": ["checklists.publish", "checklistId", checklist],
  "GET /api/admin/media": ["media.read", none, "files[]{name url size uploadDate modifiedDate}"],
  "DELETE /api/admin/media": ["media.delete", "fileName", ok],
  "POST /api/admin/upload": ["media.upload", "file", "success url fileName originalName size"],
  "POST /api/upload/video": ["media.upload", "video", "success url"],

  "GET /api/admin/reviews": ["reviews.read", none, "reviews[]{" + internal + "} stats{total published featured avgRating}"],
  "PATCH /api/admin/reviews": ["reviews.moderate", "id updates{is_published is_featured admin_notes}", internal],
  "DELETE /api/admin/reviews": ["reviews.delete", "id", ok],
  "PUT /api/reviews/[id]": ["reviews.moderate", edit, internal],
  "PATCH /api/reviews/[id]": ["reviews.moderate", "is_published is_featured admin_notes", internal],
  "DELETE /api/reviews/[id]": ["reviews.delete", none, ok],
  "GET /api/admin/video-reviews": ["reviews.read", none, adminVideo],
  "POST /api/admin/video-reviews": ["reviews.write", video, adminVideo],
  "PATCH /api/admin/video-reviews/[id]": ["reviews.moderate", video + " is_published", adminVideo],
  "DELETE /api/admin/video-reviews/[id]": ["reviews.delete", none, ok],
  "POST /api/local-reviews": ["reviews.import", "jsonFile", ok],
  "POST /api/reset-reviews": ["reviews.reset", none, ok],
  "GET /api/coupons": ["coupons.read", none, "id code phone discount business_type created_at used_at"],
  "GET /api/newsletter": ["subscribers.read", none, "id email created_at status"],
  "GET /api/newsletter/campaigns": ["campaigns.read", none, campaign],
  "POST /api/newsletter/campaigns": ["campaigns.manage", "subject content scheduledAt", campaign],
  "GET /api/newsletter/campaigns/[id]": ["campaigns.read", none, campaign],
  "PUT /api/newsletter/campaigns/[id]": ["campaigns.manage", "subject content scheduled_at", campaign],
  "DELETE /api/newsletter/campaigns/[id]": ["campaigns.delete", none, ok],
  "POST /api/newsletter/campaigns/[id]/send": ["campaigns.send", none, "success sent failed"],
  "GET /api/newsletter/sync-sendsay": ["integrations.read", none, "configured total_subscribers active_subscribers inactive_subscribers last_sync"],
  "POST /api/newsletter/sync-sendsay": ["integrations.execute", none, "success synced failed"],
  "POST /api/admin/notify-quiz-completion": ["integrations.execute", "phone discount businessType coupon answers", ok],
  "POST /api/send-email": ["integrations.execute", "to subject html text", ok],
  "POST /api/send-whatsapp-document": ["integrations.execute", "phone filePath caption", ok],
  "POST /api/generate-yandex-json": ["reviews.import", "htmlFile outputFile", ok],
  "POST /api/generate-yandex-json-remote": ["reviews.import", "companyId outputJsonFile", ok],
  "POST /api/import-yandex-reviews": ["reviews.import", "htmlFile", "success count"],
  "POST /api/import-yandex-reviews-json": ["reviews.import", "jsonFile", "success count"],
  "POST /api/sync-yandex-reviews": ["reviews.import", none, "success count"],

  "GET /api/admin/storage-debug": diagnostic,
  "GET /api/check-reviews-table": diagnostic,
  "POST /api/create-reviews-table": schema,
  "POST /api/create-settings-table": schema,
  "GET /api/debug-checklists": diagnostic,
  "GET /api/debug-email": diagnostic,
  "POST /api/debug-email": ["diagnostics.test", none, ok],
  "GET /api/debug-env": diagnostic,
  "GET /api/list-local-json-files": ["diagnostics.read", none, "files[]{name}"],
  "GET /api/list-local-reviews-files": ["diagnostics.read", none, "files[]{name}"],
  "GET /api/test-connection": diagnostic,
  "GET /api/test-email": diagnostic,
  "POST /api/test-email": ["diagnostics.test", none, ok],
  "POST /api/test-save-settings": ["diagnostics.test", none, ok],
  "GET /api/test-settings-table": diagnostic,
  "GET /api/test-supabase": diagnostic,
  "POST /api/test-supabase": ["diagnostics.test", "testEmail", ok],
  "GET /api/test-supabase-simple": diagnostic,
  "GET /api/test-yandex-email": diagnostic,
  "POST /api/test-yandex-email": ["diagnostics.test", "to", ok],
} as const satisfies Record<string, Operation>
