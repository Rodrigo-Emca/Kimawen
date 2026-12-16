export type LegalDocId = 'terminos' | 'privacidad';

export interface LegalSection {
  readonly heading: string;
  readonly paragraphs?: readonly string[];
  readonly bullets?: readonly { readonly lead?: string; readonly text: string }[];
}

export interface LegalDocument {
  readonly id: LegalDocId;
  readonly title: string;
  readonly updatedAt: string;
  readonly intro: string;
  readonly sections: readonly LegalSection[];
  readonly otherDocId: LegalDocId;
  readonly otherDocLabel: string;
  readonly standaloneHref: string;
}

export const LEGAL_DOCUMENTS: Record<LegalDocId, LegalDocument> = {
  terminos: {
    id: 'terminos',
    title: 'Condiciones del Servicio',
    updatedAt: '16 de diciembre de 2026',
    intro:
      'Al acceder o jugar a Kimawen (en versión web, móvil o escritorio), aceptás estas Condiciones del Servicio. Si no estás de acuerdo con alguna de ellas, por favor no utilices el servicio.',
    sections: [
      {
        heading: '1. Naturaleza del servicio (Desarrollo activo)',
        paragraphs: [
          'Kimawen es un videojuego independiente actualmente en desarrollo activo. Las funciones, mecánicas, mapas y datos de prueba pueden actualizarse, pausarse por mantenimiento o ajustarse entre versiones para mejorar la experiencia.',
        ],
      },
      {
        heading: '2. Cuentas de jugador y uso responsable',
        bullets: [
          { text: 'Podés jugar en modo invitado o crear una cuenta con Email o Google.' },
          { text: 'Sos responsable de mantener la confidencialidad de tus credenciales de acceso.' },
          {
            text: 'Te comprometés a elegir nombres de personaje respetuosos y a no intentar alterar, sobrecargar o vulnerar los servidores, APIs o cuentas de otros jugadores.',
          },
        ],
      },
      {
        heading: '3. Propiedad intelectual',
        paragraphs: [
          'El nombre Kimawen, su logotipo, gráficos, código, música, mapas e historias son propiedad del equipo creador de Kimawen. Te otorgamos una licencia personal, gratuita y no comercial para disfrutar del juego conforme a estas condiciones.',
        ],
      },
      {
        heading: '4. Disponibilidad y limitación de responsabilidad',
        paragraphs: [
          'El servicio se ofrece «tal cual» y según disponibilidad. Aunque aplicamos buenas prácticas de seguridad y copias de respaldo, no podemos garantizar disponibilidad ininterrumpida ni ausencia total de errores durante las etapas preliminares.',
        ],
      },
      {
        heading: '5. Privacidad',
        paragraphs: [
          'El tratamiento de tus datos personales se rige por nuestra Política de Privacidad.',
        ],
      },
      {
        heading: '6. Contacto',
        paragraphs: [
          'Ante cualquier consulta o solicitud relacionada con tu cuenta o estas condiciones, escribinos a kimawen.studio@gmail.com.',
        ],
      },
    ],
    otherDocId: 'privacidad',
    otherDocLabel: 'Ver Política de Privacidad',
    standaloneHref: './terminos.html',
  },
  privacidad: {
    id: 'privacidad',
    title: 'Política de Privacidad',
    updatedAt: '16 de diciembre de 2026',
    intro:
      'En Kimawen respetamos tu privacidad. Esta política explica de forma clara qué datos mínimos recopilamos cuando jugás en nuestra web o aplicaciones, cómo los protegemos y qué derechos tenés sobre tu información.',
    sections: [
      {
        heading: '1. Datos que recopilamos',
        bullets: [
          {
            lead: 'Modo invitado (sin cuenta):',
            text: 'podés jugar sin registrarte. Tu progreso y preferencias (audio, cámara, personaje) se guardan únicamente en el almacenamiento local de tu dispositivo.',
          },
          {
            lead: 'Cuenta con Email y contraseña:',
            text: 'guardamos tu dirección de correo electrónico, el nombre visible que elijas y tu contraseña cifrada de forma segura por el servicio de autenticación.',
          },
          {
            lead: 'Acceso con Google (OAuth 2.0):',
            text: 'solicitamos exclusivamente los permisos básicos de perfil (openid, email y profile) para identificar tu cuenta con tu correo y nombre visible. No accedemos a tu correo, archivos de Drive, contactos ni ningún otro dato de Google.',
          },
          {
            lead: 'Progreso del juego:',
            text: 'cuando utilizás funciones en la nube, almacenamos tu perfil de viajero, descubrimientos del mapa, marcadores personales y partidas guardadas asociadas a tu identificador de cuenta.',
          },
        ],
      },
      {
        heading: '2. Para qué usamos tus datos',
        bullets: [
          { text: 'Autenticar tu acceso y mantener tu sesión segura entre dispositivos.' },
          {
            text: 'Enviar correos estrictamente transaccionales (verificación de correo y restablecimiento de contraseña).',
          },
          { text: 'Guardar y sincronizar tu progreso de Kimawen.' },
          {
            text: 'Proteger el servicio frente a abusos o errores técnicos mediante registros mínimos de servidor.',
          },
        ],
      },
      {
        heading: '3. Qué NO hacemos con tus datos',
        paragraphs: [
          'No vendemos, alquilamos ni compartimos tus datos personales con terceros con fines publicitarios o comerciales. Tampoco enviamos correos promocionales no solicitados.',
        ],
      },
      {
        heading: '4. Almacenamiento y seguridad',
        paragraphs: [
          'La infraestructura de Kimawen se aloja en Amazon Web Services (AWS) con conexiones cifradas mediante HTTPS/TLS y políticas de seguridad por fila (Row Level Security) en base de datos para que cada jugador acceda únicamente a sus propios registros.',
        ],
      },
      {
        heading: '5. Tus derechos y eliminación de cuenta',
        paragraphs: [
          'Podés eliminar definitivamente tu cuenta de Kimawen desde «Tu Cuenta → Eliminar mi cuenta de Kimawen» o escribir a kimawen.studio@gmail.com desde el correo asociado a tu cuenta para solicitar acceso, rectificación o borrado.',
        ],
      },
      {
        heading: '6. Cambios en esta política',
        paragraphs: [
          'A medida que Kimawen evolucione, podremos actualizar esta Política de Privacidad. Cualquier cambio relevante se publicará en esta misma página con la fecha de actualización correspondiente.',
        ],
      },
    ],
    otherDocId: 'terminos',
    otherDocLabel: 'Ver Condiciones del Servicio',
    standaloneHref: './privacidad.html',
  },
};
