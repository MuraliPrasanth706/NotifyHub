# NotifyHub --- Notification & Job Processing Platform

## 1. Project concept

Build a backend platform that allows applications to send notifications
to users through email and SMS. The platform processes notifications
asynchronously, tracks delivery status, retries failures automatically,
and provides an admin dashboard.

Think of it as a simplified version of the notification infrastructure
used by applications such as e-commerce, food delivery, and banking
platforms.

### Example scenario

An e-commerce customer places an order:

-   Order ID: `ORD-1001`
-   Customer: Murali
-   Email: `murali@example.com`
-   Event: `ORDER_PLACED`

The e-commerce application sends a notification request to NotifyHub.
NotifyHub queues the request, processes it in the background, sends the
email, and records the delivery result.

Example notification:

> **Your order has been confirmed!**\
> Hi Murali, your order ORD-1001 has been successfully placed. We'll
> notify you when it ships.

## 2. Overall project flow

``` text
E-commerce Application
  |
  | Order placed / Password reset / Payment successful
  v
NotifyHub REST API
  | Authentication, validation, rate limiting
  v
MySQL
  | Store notification request and initial status
  v
Kafka
  | notifications topic
  v
Background Workers
  | Consumer group reads messages and sends notifications
  +---------------------+
  |                     |
  v                     v
Email (SES / Mock)   SMS (Mock)
  |                     |
  +----------+----------+
             |
             v
     Update Notification Status
     Sent / Failed / Retrying / Dead Letter
             |
             v
     React Admin Dashboard
     Delivery history and monitoring
```

The API should not wait for the email or SMS provider to finish. It
should accept the request, persist it, publish it to Kafka, and return a
response. A separate worker handles delivery.

## 3. Main project modules

### Module 1: Authentication and API management

Users should be able to register applications with NotifyHub.

Features:

-   Register and log in to NotifyHub.
-   Create an application, such as `My Ecommerce App`.
-   Generate and manage API keys.
-   Authenticate incoming notification requests using API keys.
-   Apply role-based access control for dashboard users.

Learn:

-   JWT authentication
-   API key authentication
-   Express middleware and centralized error handling
-   Request validation with DTOs and `class-validator`
-   Role-based access control (RBAC)

### Module 2: Notification API

Build APIs that client applications can call.

  Method   Endpoint                         Purpose
  -------- -------------------------------- -----------------------------
  POST     `/api/notifications`             Create a notification
  GET      `/api/notifications`             List notifications
  GET      `/api/notifications/:id`         Get notification details
  POST     `/api/notifications/:id/retry`   Retry a failed notification
  GET      `/api/templates`                 List templates
  POST     `/api/templates`                 Create a template

Example request:

``` json
{
  "event": "ORDER_PLACED",
  "channel": "EMAIL",
  "recipient": "murali@example.com",
  "subject": "Order Confirmation",
  "message": "Your order has been placed",
  "metadata": {
    "orderId": "ORD-1001"
  }
}
```

The API should validate the request, save it, and publish a message to
Kafka.

### Module 3: Kafka and background processing

This is the central module.

Imagine 10,000 customers placing orders at the same time. The API should
not make all 10,000 requests wait for email delivery.

Instead:

1.  The API receives a notification request.
2.  The API saves the notification in MySQL.
3.  The API publishes a message to the Kafka `notifications` topic, using
    the notification ID as the message key.
4.  The API returns an accepted response.
5.  Background workers in a consumer group consume messages.
6.  Workers send notifications through the appropriate provider.
7.  Workers update notification status in MySQL.
8.  Workers commit the Kafka offset only after the result is saved.

Learn:

-   Kafka brokers, topics, and partitions
-   Producers, consumers, and consumer groups
-   Message keys and ordering within a partition
-   Manual offset commits and at-least-once delivery
-   Partition count and consumer concurrency
-   Replication, producer acknowledgements (`acks`), and retention
-   Handling worker crashes, rebalancing, and redelivery

### Module 4: Retry and Dead Letter Queue (DLQ)

What happens if the email provider is temporarily unavailable?

Example failure flow:

1.  **First attempt:** The provider returns an error.
2.  **Retry:** Publish the message to a retry topic, then retry after a
    configured delay.
3.  **Further retry:** Move through the next retry topics according to
    the configured policy.
4.  **Maximum attempts reached:** Publish the message to the Dead Letter
    Queue topic.
5.  **Admin investigation:** An administrator inspects the failure and
    may manually retry it.

Kafka has no built-in per-message delay or automatic dead lettering for
ordinary consumers, so the application implements both using topics:

  Topic                       Purpose
  --------------------------- --------------------------------------
  `notifications`             New notifications
  `notifications.retry.30s`   First retry, after 30 seconds
  `notifications.retry.2m`    Second retry, after 2 minutes
  `notifications.retry.10m`   Third retry, after 10 minutes
  `notifications.dlq`         Messages that exhausted all retries

Each retry message carries its attempt number and due time. Retry
consumers pause the partition until the message is due, rather than
blocking the main topic. Commit the original offset only after the retry
or DLQ message has been published successfully.

Learn:

-   Exponential backoff
-   Retry policies
-   Retry topics and Dead Letter Queue topics
-   Idempotency
-   Duplicate message prevention
-   Failure handling

### Module 5: Database design

Use MySQL to store application and notification data.

  Table                      Purpose
  -------------------------- -------------------------------------------
  `users`                    User accounts
  `applications`             Registered client applications
  `api_keys`                 API authentication credentials
  `notification_templates`   Reusable notification templates
  `notifications`            Notification records and current statuses
  `notification_attempts`    Each delivery attempt
  `notification_events`      Notification lifecycle events

Example notification lifecycle:

``` text
PENDING -> QUEUED -> PROCESSING -> SENT
```

When an attempt fails:

``` text
PROCESSING -> RETRYING -> PROCESSING
```

If all retries fail:

``` text
PROCESSING -> FAILED / DEAD_LETTER
```

Keep delivery attempts in a separate table so that the full history can
be inspected.

For reliability, consider how database persistence and Kafka publishing
stay consistent. A transactional outbox is a useful advanced improvement
after the basic flow works.

### Module 6: Redis and scheduled jobs

Use Redis for:

-   API rate limiting.
-   Caching frequently accessed templates.
-   Temporary processing data where appropriate.

Use BullMQ for:

-   Scheduled notifications.
-   Delayed jobs.
-   Periodic cleanup tasks.

Example: A customer requests a payment reminder to be sent tomorrow at
9:00 AM.

### Module 7: React admin dashboard

Build an administrator dashboard with:

-   Total notification count.
-   Successful and failed delivery counts.
-   Filters for channel, date, recipient, and status.
-   Notification detail view.
-   Retry history.
-   Manual retry for eligible failed notifications.
-   Kafka consumer lag and worker health indicators.

## 4. Technology stack

Introduce technologies gradually. Do not build every component at once.

  Technology                Purpose
  ------------------------- ------------------------------------------
  React.js + TypeScript     Frontend admin dashboard
  Express.js + TypeScript   REST APIs and business logic
  Node.js                   Backend runtime
  MySQL                     Persistent storage
  TypeORM                   Database ORM and migrations
  Apache Kafka              Asynchronous messaging and event streaming
  Redis                     Caching and rate limiting
  BullMQ                    Scheduled and background jobs
  AWS SES / Mock provider   Email delivery
  Mock provider             SMS delivery initially
  JWT + API keys            Dashboard and client app authentication
  class-validator           Request validation
  Swagger / OpenAPI         API documentation
  Jest + Supertest          Automated testing
  Docker + Docker Compose   Containers and local infrastructure
  Git + GitHub              Version control
  GitHub Actions            CI/CD
  Aiven + AWS / Render      Deployment

**Important:** Kafka is the only message broker in this project. Start
with a single local broker and one topic. First understand partitions,
consumer groups, offset commits, retries, and failure handling. BullMQ
only handles timing: when a scheduled notification is due, its job
publishes the message to Kafka for delivery.

## 5. Backend concepts you will learn

  Concept                        Where you will use it
  ------------------------------ ------------------------------------
  Node.js event loop             Handling API requests
  Async/await                    Database and provider calls
  TypeScript generics            Reusable services and repositories
  Express middleware             Authentication and validation
  JWT and RBAC                   Application access
  SQL joins and indexes          Notification queries
  Transactions                   Reliable database updates
  Redis                          Rate limiting and caching
  Kafka                          Asynchronous processing
  Retry and DLQ                  Failure handling
  Idempotency                    Preventing duplicate sends
  Horizontal scaling             Consumer groups and partitions
  Docker                         Running services together
  Logging and monitoring         Production debugging
  Unit and integration testing   Reliability

## 6. Eight-week development roadmap

  Week   Deliverable
  ------ ----------------------------------------------------------
  1      Express, TypeScript, MySQL, TypeORM, Swagger, and basic APIs
  2      Authentication, API keys, and templates
  3      Kafka producer and consumer group
  4      Email delivery, retry, DLQ, and idempotency
  5      Redis, rate limiting, and BullMQ
  6      Testing, Docker, GitHub Actions, logging, and monitoring
  7      React admin dashboard
  8      Deployment, documentation, and architecture improvements

Keep the scope focused. A reliable, tested, deployable system is more
valuable than a large list of unfinished features.

## 7. First milestone: send one notification through Kafka

Do not start with all seven modules. First build this small end-to-end
flow:

1.  Initialize a Node.js + Express + TypeScript project.
2.  Run a single Kafka broker locally using Docker (KRaft mode, no
    ZooKeeper).
3.  Create a Kafka topic called `notifications` with 3 partitions.
4.  Create `POST /api/notifications`.
5.  Publish the notification payload to the Kafka topic.
6.  Create a separate worker process (a second Node.js entry point) that
    joins a consumer group and consumes the message.
7.  Log the notification payload from the worker.

**Milestone complete:** You can send a request to your API and see a
separate process receive and process the notification.

After that, add features in this order:

1.  Persist notification records in MySQL.
2.  Add email delivery behind a provider interface: start with the mock
    provider, then add AWS SES in sandbox mode. Keep SMS as a mock.
3.  Add manual offset commits and failure handling.
4.  Add retry topics with backoff and a Dead Letter Queue topic.
5.  Add idempotency to prevent duplicate delivery.
6.  Add authentication, API keys, and rate limiting.
7.  Add the admin dashboard.
8.  Add CI/CD with GitHub Actions, deployment, and monitoring.

## 8. Suggested daily schedule

For a 4--5 hour daily preparation window:

  Activity                                                        Time
  ------------------------------------------- ------------------------
  Learn one backend concept                                 45 minutes
  Implement a project feature                              120 minutes
  Testing and debugging                                     45 minutes
  DSA and interview preparation                             45 minutes
  Job applications and recruiter follow-ups                 30 minutes
  **Total**                                     **4 hours 45 minutes**

## 9. Reference documentation

-   [TypeScript Documentation](https://www.typescriptlang.org/docs/)
-   [BullMQ Documentation](https://docs.bullmq.io/)
-   [Apache Kafka
    Documentation](https://kafka.apache.org/documentation/)
-   [Express Documentation](https://expressjs.com/)
-   [TypeORM Documentation](https://typeorm.io/)
-   [MySQL Documentation](https://dev.mysql.com/doc/)
-   [AWS SES Documentation](https://docs.aws.amazon.com/ses/)
-   [Docker Documentation](https://docs.docker.com/)

## Final recommendation

Treat NotifyHub as your main portfolio project. Focus on building a
reliable, tested, deployable system rather than adding technologies for
their own sake.

The strongest learning sequence is:

**REST API → MySQL → Kafka → Workers → Retries and DLQ → Redis →
Testing and Docker → Dashboard → Deployment.**

Use Novu as a production codebase to study later. Compare its queue
processing, provider integrations, and failure-handling design with the
system you have built.
