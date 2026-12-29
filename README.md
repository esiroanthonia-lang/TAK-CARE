# TAK Care — Full-Stack Web Platform

Production-ready, zero-dependency full-stack Node.js web application for **TAK Care** (Cleaning, Home Care, Property Care & Facilities Management).

## Features
- **Public Website**: Home (with live Naira estimator), About Us, 5 dedicated SEO service pages, Subscription Plans, Projects & Gallery (with live category filters), FAQs, Contact Us, Careers, Privacy Policy, and Terms & Conditions.
- **Customer accounts**: Sign in to follow bookings, accept quotes and save properties.
- **Admin dashboard**: Booking status, team assignment, sending quotes, service prices, and contact and job messages.
- **Real Backend API (`server.js`)**: Zero-dependency Node.js HTTP server with persistent JSON datastore (`data/db.json`), `scrypt` password hashing, HMAC-signed session tokens, and REST API endpoints for auth, services, bookings, saved properties, contact enquiries, and career applications.

## Quick Start

```bash
npm start
```

Open `http://localhost:3000` in your browser.

## Accounts
- **Customers** create an account from the "Sign in" link to follow their bookings, accept quotes and save properties. Booking without an account also works.
- **Admin**: there is no built-in admin. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ characters) as environment variables; the server creates or updates that admin account when it starts. Sign in with it from the "Sign in" link to open the dashboard.

## Data on Render's free plan
Bookings and accounts are saved in `data/db.json`. Render's free plan wipes that file whenever the service restarts or redeploys, so move to a paid plan with a persistent disk, or a database, before taking real bookings.

## API Endpoints
- `GET /api/health`
- `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me`
- `GET /api/services` · `PATCH /api/services/:id`
- `GET /api/bookings` · `POST /api/bookings` · `PATCH /api/bookings/:ref`
- `GET /api/properties` · `POST /api/properties`
- `POST /api/contact` · `POST /api/careers`
- `GET /api/admin/messages` (admin)
