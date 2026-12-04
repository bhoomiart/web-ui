# Bhoomi Art - E-Commerce Platform

A Next.js 16 + Supabase e-commerce platform for handcrafted pottery and artisanal products, featuring WhatsApp-first ordering and comprehensive admin management.

## 🌟 Key Features

### Customer Experience

- Product catalog with categories and collections
- Shopping cart with real-time stock validation
- WhatsApp-first ordering (enquiry system)
- Order tracking and history
- Product reviews and ratings
- Restock notifications
- Custom order requests

### Admin Dashboard

- Product & inventory management
- Order processing workflow
- WhatsApp enquiry management
- Customer management
- Analytics and reporting
- Real-time notifications (email + push)

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- npm/yarn/pnpm/bun
- Supabase account
- Resend account (for email notifications)

### Installation

1. **Clone the repository**

```bash
git clone <repository-url>
cd bhoomi-art
```

2. **Install dependencies**

```bash
npm install
```

3. **Set up environment variables**

Copy `.env.local.example` to `.env.local` and configure:

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Resend Email (https://resend.com)
RESEND_API_KEY=re_your_key_here
EMAIL_FROM=Bhoomi Art <orders@yourdomain.com>
ADMIN_EMAIL=admin@yourdomain.com

# Web Push Notifications
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your_vapid_public_key
VAPID_PRIVATE_KEY=your_vapid_private_key
VAPID_SUBJECT=mailto:admin@yourdomain.com
```

4. **Generate VAPID keys for push notifications**

```bash
npx web-push generate-vapid-keys
```

Copy the output to your `.env.local` file.

5. **Run database migrations**

Apply migrations via Supabase CLI or dashboard:

```bash
supabase db push
```

6. **Generate TypeScript types**

```bash
supabase gen types typescript --local > lib/types/database.ts
```

7. **Start development server**

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📦 WhatsApp Enquiry System

### Overview

The WhatsApp enquiry system allows customers to place orders via WhatsApp. When a customer submits their cart, an enquiry is created with:

- Unique reference number (ENQ-YYYYMMDD-XXXX)
- Automatic stock reservation
- Admin notifications (email + desktop push)

Admins can then manage enquiries and convert them into formal orders with delivery details.

### Customer Flow

1. Customer adds products to cart
2. Proceeds to checkout
3. Clicks "Send WhatsApp Order"
4. WhatsApp opens with pre-filled message including enquiry reference
5. Customer redirected to order confirmation page
6. Cart is cleared

### Admin Flow

1. Admin receives notification (email + desktop push)
2. Views enquiry in admin panel
3. Can contact customer via WhatsApp quick-link
4. Updates enquiry status (New → Contacted → Converted → Closed)
5. Converts enquiry to formal order with delivery address
6. Order appears in orders list with status=Pending

### Stock Management

- **On enquiry creation**: Stock is reserved for ready-to-ship products
- **On enquiry close**: Reserved stock is released back to inventory
- **On conversion to order**: Stock reservation transfers from enquiry to order (no double-reservation)

### Configuration

**Email Notifications** (via Resend):

1. Sign up at [resend.com](https://resend.com)
2. Verify your sending domain
3. Add API key to `.env.local`
4. Emails sent on new enquiry to `ADMIN_EMAIL`

**Desktop Push Notifications**:

1. Generate VAPID keys: `npx web-push generate-vapid-keys`
2. Add keys to `.env.local`
3. Admin must grant notification permission when logging in
4. Push sent to all subscribed admins on new enquiry

**Service Worker**:

- Located at `public/sw.js`
- Handles push notification display and click events
- Auto-registers when admin visits dashboard
- Requires HTTPS in production

---

## 🧪 Testing

### Unit Tests

```bash
# Run all unit tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode
npm run test:ui
```

**Test coverage**: 50 tests covering:

- Enquiry reference generation (ENQ-YYYYMMDD-XXXX)
- Order total calculations
- Status transition state machine

### Integration Tests (Playwright)

```bash
# Run all E2E tests
npm run qa

# Run with UI
npm run qa:ui

# Storefront tests only
npm run qa:storefront

# Admin tests only
npm run qa:admin
```

### Manual Testing

See `docs/test-plan.md` for comprehensive manual test cases.

---

## 📂 Project Structure

```
bhoomi-art/
├── app/                      # Next.js app directory
│   ├── (admin)/             # Admin dashboard routes
│   │   ├── admin/
│   │   │   ├── dashboard/
│   │   │   ├── enquiries/   # Enquiry management
│   │   │   ├── orders/
│   │   │   ├── products/
│   │   │   └── ...
│   ├── (storefront)/        # Customer-facing routes
│   │   ├── checkout/        # Checkout & enquiry creation
│   │   ├── product/
│   │   └── ...
│   └── api/                 # API routes
│       ├── enquiry/         # POST /api/enquiry
│       └── admin/
│           ├── enquiries/
│           │   └── [id]/
│           │       ├── status/   # PATCH status
│           │       └── convert/  # POST convert to order
│           └── push-subscription/ # POST/DELETE subscriptions
├── components/              # React components
│   ├── admin/              # Admin-specific components
│   │   ├── EnquiryActionsPanel.tsx
│   │   └── PushNotificationSetup.tsx
│   └── ...
├── lib/                    # Shared utilities
│   ├── db/                 # Database query functions
│   │   ├── enquiries.ts    # Enquiry queries
│   │   ├── orders.ts
│   │   └── ...
│   ├── email.ts            # Resend email sender
│   ├── push.ts             # Web Push sender
│   └── ...
├── supabase/
│   └── migrations/         # Database migrations
│       ├── 033_enquiries.sql
│       └── 034_convert_enquiry_to_order.sql
├── tests/                  # Test files
│   └── unit/              # Unit tests
│       ├── enquiry-ref-generator.test.ts
│       ├── enquiry-total-calculation.test.ts
│       └── enquiry-status-transitions.test.ts
├── public/
│   └── sw.js              # Service worker for push notifications
└── ...
```

---

## 🔐 Security

### Authentication & Authorization

- Customer authentication via Supabase Auth
- Admin-only routes protected by role checks
- Service role-only database functions

### Data Protection

- SQL injection prevention (parameterized queries)
- XSS protection (React auto-escaping)
- CSRF protection (Next.js default)
- Row-level locking prevents race conditions
- Secrets stored in environment variables (never committed)

### Production Checklist

- [ ] HTTPS enabled (required for push notifications)
- [ ] Environment variables secured
- [ ] RLS policies reviewed
- [ ] API rate limiting configured
- [ ] Service worker served from same origin

---

## 🚢 Deployment

### Database Migration

1. Backup production database
2. Apply migrations 033 and 034 via Supabase dashboard or CLI
3. Verify tables exist: `enquiries`, `enquiry_items`, `push_subscriptions`
4. Regenerate types: `supabase gen types typescript`

### Environment Setup

1. Configure all environment variables in production
2. Generate production VAPID keys
3. Set up Resend account and verify domain
4. Add API keys to production environment

### Deploy Application

```bash
# Build for production
npm run build

# Start production server
npm start
```

Or deploy to Vercel:

```bash
vercel --prod
```

### Post-Deployment Verification

1. Test enquiry creation from customer side
2. Verify admin receives email + push notification
3. Test enquiry → order conversion
4. Check stock reservation/release works
5. Test on mobile device (WhatsApp integration)

---

## 📊 Database Schema

### Core Tables

- **products** - Product catalog
- **product_variants** - Size/color variants
- **inventory** - Stock tracking
- **categories** / **subcategories** - Product organization
- **collections** - Curated product sets
- **orders** / **order_items** - Order management
- **customers** - Customer profiles
- **product_reviews** - Customer reviews

### Enquiry Tables

- **enquiries** - WhatsApp enquiries with status tracking
- **enquiry_items** - Items in each enquiry
- **push_subscriptions** - Admin push notification subscriptions

### Key Functions

- `create_enquiry_with_stock()` - Atomically creates enquiry + reserves stock
- `release_enquiry_stock()` - Releases reserved stock
- `convert_enquiry_to_order()` - Converts enquiry to formal order
- `create_order_with_stock()` - Atomically creates order + reserves stock

---

## 🛠️ Development

### Code Quality

```bash
# TypeScript check
npx tsc --noEmit

# Lint
npm run lint

# Format
npm run format

# Fix lint issues
npm run lint:fix
```

### Database Changes

1. Create migration file in `supabase/migrations/`
2. Apply locally: `supabase db push`
3. Regenerate types: `supabase gen types typescript`
4. Update TypeScript interfaces as needed

### Adding Tests

- Unit tests: `tests/unit/*.test.ts`
- Integration tests: `qa/*.spec.ts` (Playwright)
- Run tests before committing

---

## 📝 Scripts

```bash
# Development
npm run dev              # Start dev server
npm run build            # Production build
npm start                # Start production server

# Code Quality
npm run lint             # Run ESLint
npm run lint:fix         # Fix ESLint issues
npm run format           # Format with Prettier
npm run format:check     # Check formatting

# Testing
npm test                 # Run unit tests
npm run test:coverage    # Test coverage report
npm run qa               # Run E2E tests
npm run qa:ui            # E2E tests with UI
```

---

## 🤝 Contributing

1. Create a feature branch
2. Make your changes
3. Add/update tests
4. Run `npm run lint` and `npm test`
5. Submit a pull request

---

## 📄 License

[Add your license here]

---

## 🔗 Links

- [Next.js Documentation](https://nextjs.org/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [Resend Documentation](https://resend.com/docs)
- [Web Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)

---

## 📞 Support

For issues or questions:

- Create an issue in this repository
- Contact: [your-email@domain.com]
