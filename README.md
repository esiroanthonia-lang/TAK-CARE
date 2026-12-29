# TAK Care — Full-Stack Web Platform

Production-ready, zero-dependency full-stack Node.js web application for **TAK Care** (Cleaning, Home Care, Property Care & Facilities Management).

## Features
- **Public Website**: Home (with live Naira estimator), About Us, 5 dedicated SEO service pages, Subscription Plans, Projects & Gallery (with live category filters), FAQs, Contact Us, Careers, Privacy Policy, and Terms & Conditions.
- **Customer Portal**: Live bookings, quote acceptance, and saved Nigerian properties synced with the backend.
- **Admin Dashboard**: Staff assignment, status updates, quote issuance, and live service base price updates.
- **Real Backend API (`server.js`)**: Zero-dependency Node.js HTTP server with persistent JSON datastore (`data/db.json`), `scrypt` password hashing, HMAC-signed session tokens, and REST API endpoints for auth, services, bookings, saved properties, contact enquiries, and career applications.

## Quick Start

```bash
npm start
```

Open `http://localhost:3000` in your browser.

## Demo Accounts
- **Admin**: `admin@takcare.ng` / `admin123`
- **Customer**: `adebayo.johnson@example.ng` / `customer123`

## API Endpoints
- `GET /api/health`
- `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me`
- `GET /api/services` · `PATCH /api/services/:id`
- `GET /api/bookings` · `POST /api/bookings` · `PATCH /api/bookings/:ref`
- `GET /api/properties` · `POST /api/properties`
- `POST /api/contact` · `POST /api/careers`
- `POST /api/admin/reset`
