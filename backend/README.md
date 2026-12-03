# EcoWard Spring Boot Backend

REST API backend for the EcoWard Bengaluru E-Waste Optimizer React frontend.

## Run locally
Requires Java 17+ and Maven 3.9+:

```bash
cd backend
mvn spring-boot:run
```

The backend runs on `http://localhost:8080` and uses an in-memory H2 database by default.

## Optional PostgreSQL configuration
Set these environment variables before starting:

```bash
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/ecoward
SPRING_DATASOURCE_USERNAME=postgres
SPRING_DATASOURCE_PASSWORD=your_password
APP_AUTH_SECRET=replace-with-a-long-random-secret
```
