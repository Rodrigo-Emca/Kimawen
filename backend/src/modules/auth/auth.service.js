import { createServerAdmin } from '@aws-amplifygen3/auth-js/server';
import { qualifyTable } from '../../db/pool.js';

export const DELETE_ACCOUNT_CONFIRMATION_WORD = 'ELIMINAR';

export function isValidDeleteConfirmation(value) {
  return (
    typeof value === 'string' &&
    value.trim().toUpperCase() === DELETE_ACCOUNT_CONFIRMATION_WORD
  );
}

async function deletePlayerGameRows(pool, schema, userId) {
  if (!pool || !userId) return;

  const tables = [
    { table: 'saves', column: 'player_id' },
    { table: 'player_world_discovery', column: 'player_id' },
    { table: 'players', column: 'id' },
  ];

  for (const { table, column } of tables) {
    try {
      const qualified = qualifyTable(schema, table);
      await pool.query(`DELETE FROM ${qualified} WHERE ${column} = $1`, [userId]);
    } catch (error) {
      // 42P01 = undefined_table: tolerar si alguna tabla aún no existe en este schema
      if (error?.code !== '42P01') {
        throw error;
      }
    }
  }
}

export function createAmplifyAccountDeleter({
  config,
  dbPool = null,
  adminFactory = createServerAdmin,
} = {}) {
  const backendUrl = config?.amplifyAuth?.backendUrl?.replace(/\/+$/, '') ?? '';
  if (!backendUrl) {
    return null;
  }

  return async ({ user }) => {
    const userId = user?.id?.trim();
    if (!userId) {
      const error = new Error('No se pudo identificar la cuenta a eliminar.');
      error.statusCode = 400;
      throw error;
    }

    const schema = config?.database?.schema || 'public';
    await deletePlayerGameRows(dbPool, schema, userId);

    const region =
      process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-2';
    const admin = adminFactory({
      baseUrl: `${backendUrl}/auth`,
      region,
    });

    const { error } = await admin.deleteUser({ userId });
    if (error) {
      const err = new Error(
        error.code === 'USER_HAS_DEPENDENT_ROWS'
          ? 'Quedan registros vinculados a tu cuenta que impidieron eliminarla. Contactá a kimawen.studio@gmail.com.'
          : 'No pudimos eliminar tu cuenta en este momento. Intentá nuevamente en unos minutos.'
      );
      err.statusCode = error.status && error.status >= 400 ? error.status : 502;
      throw err;
    }

    return {
      deleted: true,
      userId,
    };
  };
}
