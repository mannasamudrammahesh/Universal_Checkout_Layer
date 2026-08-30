# Universal Checkout Layer

**Razorpay AI Buildathon | Track: AI Growth & Agentic Commerce**

---

## 1. Problem Statement

As commerce evolves from traditional human browsing to autonomous agentic shopping, the industry is witnessing an architectural paradigm shift. Emerging protocol proposals like **ACP (Agentic Commerce Protocol)** and **AP2 (Agent Payment Protocol)** recognize that AI agents will soon discover, negotiate, and execute purchases across independent platforms on behalf of consumers. However, existing payment infrastructures lack a **trust-bounded authorization and governance layer**: there is no standard way for a human user to delegate spending authority to an AI agent with hard financial ceilings, domain restrictions, and explainable auditability, while allowing both humans and agents to checkout through a single unified interface. Without cryptographically verifiable mandates and real-time policy enforcement, giving autonomous agents access to capital poses severe financial and security risks.

---

## 2. What This Project Solves

The **Universal Checkout Layer** is an open, platform-agnostic checkout gateway that bridges humans, autonomous AI agents, merchant platforms, and payment providers (Razorpay) into a single unified framework:

- 🛡️ **Bounded Agentic Delegation (Mandates)**: Users grant AI agents scoped permissions (e.g., *"You may spend up to ₹500 on groceries from FreshCart today"*). If an agent attempts an unauthorized purchase, the mandate layer blocks it **before** reaching payment gateways.
- 🌐 **Platform-Agnostic Checkout**: Independent merchants (BookNest, FreshCart, GadgetHub) expose standard catalogs, and both human shoppers and AI agents purchase through the exact same `/checkout` API without platform-specific code.
- 🔍 **Radical Explainability & Observability**: Every transaction attempt, approved checkout, and policy rejection is logged with exact human-readable reasons (e.g., *"Requested amount ₹899.00 exceeds mandate limit of ₹500.00"*).
- 💳 **Production Payment Integration**: Directly integrates Razorpay Orders API, Payment Links API, and webhook signature verification in test mode.

---

## 3. Architecture Diagram

```mermaid
flowchart TD
    subgraph Buyers["Buyer Interfaces"]
        Human["👤 Human Shopper\n(Storefront Web UI)"]
        Agent["🤖 Autonomous AI Agent\n(Natural Language NLP Interface)"]
    end

    subgraph MerchantPlatforms["Merchant Platforms"]
        P1["📚 Platform A: BookNest\n(Books)"]
        P2["🥦 Platform B: FreshCart\n(Groceries)"]
        P3["⚡ Platform C: GadgetHub\n(Electronics)"]
    end

    subgraph CoreLayer["Universal Checkout Layer (UACP)"]
        CatalogAPI["📦 Generic Catalog API\n(/catalog/:platformId)"]
        MandateEngine["🛡️ Mandate Policy Engine\n(verifyMandate())"]
        DecisionEngine["⚖️ Decision & Governance Layer"]
        SharedCheckout["💳 Unified Checkout Gateway\n(POST /checkout)"]
        AuditLog[("🔍 Immutable Audit Log\n(SQLite /audit)")]
    end

    subgraph PaymentGateway["Payment Provider"]
        RazorpayAPI["⚡ Razorpay Test Gateway\n(Orders + Payment Links API)"]
        RazorpayWebhook["🔔 Webhook Handler\n(HMAC Signature Verification)"]
    end

    %% Flow connections
    P1 -.-> CatalogAPI
    P2 -.-> CatalogAPI
    P3 -.-> CatalogAPI

    Human -->|"POST /checkout, buyer_type: human"| SharedCheckout
    Agent -->|"POST /agent/purchase"| DecisionEngine
    DecisionEngine -->|"Check Policy & Bounds"| MandateEngine
    MandateEngine -->|"Approved"| SharedCheckout
    MandateEngine -.->|"Rejected / Blocked"| AuditLog

    SharedCheckout -->|"Log Attempt & Approval"| AuditLog
    SharedCheckout -->|"Create Order & Payment Link"| RazorpayAPI
    RazorpayAPI -->|"Return Payment Link"| SharedCheckout
    SharedCheckout -->|"Deliver Payment Link"| Human
    SharedCheckout -->|"Deliver Payment Link"| Agent

    RazorpayWebhook -->|"payment.captured / failed"| SharedCheckout
    RazorpayWebhook -->|"Update Transaction & Log Settlement"| AuditLog
```

---

## 4. Setup & Run Instructions

Tested on a clean environment. Follow these exact steps:

### 1. Clone & Install Dependencies
```bash
git clone <repository-url>
cd universal-checkout-layer
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and insert your Razorpay Test API keys:
```ini
# .env
RAZORPAY_KEY_ID=your_RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET=your_RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret_here
PORT=3000
NODE_ENV=development
```

### 3. Seed Database
Seeds 15 realistic products across BookNest, FreshCart, and GadgetHub:
```bash
npm run seed
```

### 4. Start the Application
```bash
npm start
```
The server and interactive portal will start at **`http://localhost:3000`**.

### 5. Run the Automated Test Suite
```bash
npm run test:flow
```

---

## 5. Key Design Decisions & Why

1. **Mandate System as a Pre-Payment Gatekeeper**:
   - *Decision*: In agentic flows, mandate verification executes synchronously **before** creating Razorpay orders or payment links.
   - *Why*: Prevents orphan orders on payment gateways, eliminates unauthorized financial commitments, and guarantees zero cost for rejected attempts.
2. **Unified `/checkout` API for Humans & Agents**:
   - *Decision*: Both `buyer_type: "human"` and `buyer_type: "agent"` hit the exact same checkout endpoint and service pipeline.
   - *Why*: Proves that merchant platforms do not need separate infrastructure or special adapters for AI agents.
3. **Deterministic Human-Readable Explainability**:
   - *Decision*: Rejections do not return opaque boolean `false` or generic `403 Denied`; they return specific contextual strings comparing attempted attributes against mandate bounds.
   - *Why*: Autonomous agents need explicit reasons to intelligently self-correct, adjust parameters, or explain the blockage to their human supervisor.
4. **Pure Native Synchronous SQLite (`node:sqlite`)**:
   - *Decision*: Uses Node.js 23's built-in `node:sqlite` `DatabaseSync` engine.
   - *Why*: Zero native compilation dependencies, cross-platform stability (Windows/macOS/Linux), and deterministic synchronous ACID transactions.

---

## 6. Known Limitations & Roadmap

- **Multi-Agent Mandate Delegation**: In future versions, mandates could be sub-delegated (e.g., Human Principal → Master Executive Agent → Specialized Grocery Sub-Agent with sub-limits).
- **Periodic/Subscription Budget Reset**: Currently mandates support lifetime spending caps per mandate ID; recurring rolling budgets (e.g., ₹2,000/week) are slated for Phase 4.
- **Merchant API Adapters**: Currently reads from platform catalog tables; future iterations will support live webhook/REST synchronization with Shopify, WooCommerce, and custom ERPs.
- **On-Chain Mandate Attestation**: Storing mandate cryptographic signatures on public L2 rails for decentralized auditability.

---

## 7. Open Protocol Specification

See [`PROTOCOL_SPEC.md`](./PROTOCOL_SPEC.md) for the complete open JSON schemas and protocol specifications for Platform Catalogs, Human Mandates, Unified Checkout, and the Audit Subsystem.
