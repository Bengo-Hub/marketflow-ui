# Embeddable Chat Widget

Single-file vanilla JS widget that injects a shadow-DOM chat panel into any host page.

## Plain HTML

```html
<script
  src="https://marketflow.codevertexafrica.com/widget/chat.js"
  data-tenant="YOUR_TENANT_SLUG_OR_UUID"
  data-api-url="https://marketflowai.codevertexafrica.com"
  data-primary-color="#9100B0"
  data-logo-url="https://example.com/logo.png"
  async></script>
```

## React and Next.js

The widget reads its options from its own `<script>` tag, so it is loaded as a script tag, not imported as a module. In Next.js:

```tsx
import Script from "next/script";

export function ChatWidget() {
  return (
    <Script
      src="https://marketflow.codevertexafrica.com/widget/chat.js"
      strategy="lazyOnload"
      data-tenant="YOUR_TENANT_SLUG_OR_UUID"
      data-api-url="https://marketflowai.codevertexafrica.com"
      data-primary-color="#9100B0"
    />
  );
}
```

In a plain React app, the same tag goes in `index.html`, or a component adds it once:

```tsx
useEffect(() => {
  const s = document.createElement("script");
  s.src = "https://marketflow.codevertexafrica.com/widget/chat.js";
  s.async = true;
  s.dataset.tenant = "YOUR_TENANT_SLUG_OR_UUID";
  s.dataset.apiUrl = "https://marketflowai.codevertexafrica.com";
  document.body.appendChild(s);
  return () => s.remove();
}, []);
```

## Options

| Attribute | Meaning |
|---|---|
| `data-tenant` | The business slug or UUID (required). |
| `data-api-url` | The assistant API. |
| `data-widget-title` | The assistant's name in the header (default Vera). |
| `data-subtitle` | The line under the name, usually the business name. |
| `data-primary-color`, `data-accent-color` | Header and button colours. |
| `data-logo-url` | The business logo in the button and header. Only an `https://` link is used; a logo that fails to load falls back to the first letter of the name. |
| `data-whatsapp`, `data-phone`, `data-email`, `data-call-url` | Contact buttons in the header. |
| `data-theme` | `light`, `dark` or `auto`. |
| `data-autoopen` | `true` opens the panel on load. |
| `data-owner-verify` | `true` lets an account owner of the business's own product (Hadia) prove the phone or email they signed up with. After a question about "my registry", "my gifts", "my account" and the like, the widget shows a code card; the product sends the code, and the token it returns goes with each chat message for 30 minutes so Vera can answer about that account. Needs a `customer_verify` provider setting for the tenant in MarketFlow (base_url of the product). A signed-in page can pass its own token: `window.dispatchEvent(new CustomEvent('vera:owner-token', {detail: {token, expires_in}}))`. |
| (no `data-logo-url`) | Since 28 November 2026 the widget then shows the tenant's own logo from its MarketFlow public profile (`GET /api/v1/public/widget-config?tenant=`, https only), so a site that only names its tenant still shows its brand. |
| `data-quick-actions` | The business's own quick actions on the welcome screen, in place of the defaults: up to 5, separated by `\|`. A plain label is sent to Vera as a question; `Label>/path` or `Label>https://...` opens that page. A label with "report" or "not working" opens the support form. Example (Hadia): `Create a gift registry>/sign-in?next=%2Fapp%2Fregistries%2Fnew\|Find a couple's registry>/search\|How do M-Pesa cash gifts work?\|Is Hadia free to use?\|Report a problem`. |

`data-widget-title` is the assistant's name everywhere in the widget: the greeting, the "thinking" line, and any "Vera" in a reply, which reads as that name ("Aloe Vera" is left alone). Codevertex's own sites keep "Vera"; a tenant's site uses its own brand, for example `Hadia AI`.

The launcher is a speech-bubble shape (rounded with one square corner), with the logo in a rounded square.

The widget:
- Renders a floating button in the bottom-right corner and opens a 360×520 panel on click.
- Sends messages to `POST {api-url}/api/v1/public/chat` with the `X-Tenant-ID` header.
- Keeps a `session_id` across turns.
- Uses Shadow DOM, so host-page CSS cannot leak into the widget.
- Opens a "Get help" form on a support or escalate question (name, email, optional phone or WhatsApp, the question, priority). The visitor verifies their email with a six digit code, then the form posts to `POST {api-url}/api/v1/public/support` with `X-Tenant-ID` and `X-OTP-Token`, body `{name, phone, subject, description, priority, page}`. marketflow-ai decides where it goes: a Codevertex platform ticket for a technical problem, a ticket in the business's own queue when its plan includes ticketing, or an email and WhatsApp message to the business's team. The widget shows the server's `message` as it is (it carries the ticket number or says where the request went, and never a reply time the business has not set). For `route` `contact_only` it shows the business's email and WhatsApp from `contact` as buttons. A business with the routing off answers as the old ticket route did, with `ticket_number` only. The routing and its settings are in marketflow `docs/agents-architecture.md`, "Support routing from the widget", and marketflow-ai `docs/support-routing.md`.
- Reads `GET {api-url}/api/v1/public/widget-config?tenant={slug}` on load. When the business's plan includes white label (the Business plan), "Powered by Codevertex" stays hidden, as on the `/p`, `/f` and `/book` pages. The plan decides this on the server; no attribute turns the badge off.

## Cache

Served by the dashboard's static handler; ingress should set `Cache-Control: public, max-age=3600` on `/widget/*`.
