<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- help_level (required): MEDIUM (saved per user preference).

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion
<!-- END AWS Agent Toolkit rules -->

<!-- BEGIN Kimawen local operations rules -->
# Reglas Operativas Locales — Kimawen

- **Rutina diaria `Inicia`:** cuando el usuario escriba `Inicia` (o `/inicia`), activar y ejecutar la skill `iniciar-jornada` (`skills/iniciar-jornada/SKILL.md`).
- **Reporte diario automático de AWS (1 vez al día):** al comenzar la primera conversación de un nuevo día calendario, comprobar `aws-ops/ultimo-reporte.json`. Si `lastRunDate` es distinto a la fecha local de hoy (`YYYY-MM-DD`), ejecutar el reporte de consumos de `monitorear-aws` (`skills/monitorear-aws/SKILL.md`) — o `iniciar-jornada` completo si el usuario está arrancando la jornada — y actualizar `aws-ops/ultimo-reporte.json`.
- **Recordatorio pre-release `v1.0.0`:** cuando el juego esté listo para preparar su primera versión limpia de lanzamiento (`v1.0.0`), recordar al usuario activar las alertas automáticas 24/7 en AWS documentadas en `aws-ops/README.md` y registradas en `backend/docs/tareas-pendientes.md` (`T-010`: AWS Budgets por email, CloudWatch Alarms de `AWS/AmplifyGen3` y Spend Limit en AWS Settings > Billing).
- **Regla de Objetos con Cambios de Estado por Tiempo (`WorldClock`):** todo objeto o entidad jugable que evolucione con el tiempo (cultivos, rebrotes de árboles, talleres/hornos, recursos regenerables, cofres con recarga, clima o eventos) DEBE:
  1. Calcular sus transiciones de estado determinísticamente a partir de marcas de tiempo reales (`Date.now()`) en lógica pura (`src/core/`), evitando pérdida de precisión por redondeos acumulados entre ticks.
  2. Conectarse al **reloj unificado de entidades del mundo** (`WorldView.stepLiveWorldEntities(nowMs)`), disparado automáticamente desde el propio bucle de render (`WorldViewport.onWorldClockTick` cada `~250 ms` reales, **sin quedar bloqueado por `isPaused()`**), más sincronización inmediata al cerrar menús/pausa, al recuperar visibilidad/foco (`visibilitychange`, `window.focus`) y antes de construir cualquier menú contextual.
  3. Actualizar su capa visual 3D (y el mapa de colisiones si cambia su geometría/estado) de forma idempotente y autónoma en cada transición, sin requerir jamás que el jugador haga clic o interactúe con otro objeto para refrescar la escena.
- **Guía oficial de estilo UI (`Madera y Pergamino`):** toda interfaz nueva o rediseñada (modales, inventarios, libro, paneles) debe respetar estrictamente los tokens normalizados en `frontend/src/styles/tokens.css` y las pautas de `frontend/docs/guia-de-estilo-ui.md` (sin contornos `#000000`, usando siempre sepia oscuro `#3A2314`/`#2B1E1B`, madera `#5C3B24`/`#7A5134`, pergamino `#EFE2C6`/`#DFCCA6`, slots biselados `#E2CEAB` y acentos dorados `#E5B567`).
<!-- END Kimawen local operations rules -->
