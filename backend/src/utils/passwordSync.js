import OrganizationUser from '../models/OrganizationUser.js';
import ClientUser from '../modules/clients/clientUserModel.js';
import logger from '../config/logger.js';

/**
 * Sincroniza a senha entre contextos de um usuário DENTRO da mesma organização
 * (OrganizationUser e ClientUser). Nunca sincroniza cross-tenant sem organizationId.
 * @param {string} email - Email do usuário
 * @param {string} newPasswordHash - Hash da nova senha (já criptografado com bcrypt)
 * @param {Object} [options] - Opções de escopo
 * @param {string} [options.organizationId] - ID da organização para isolamento multi-tenant
 * @returns {Promise<Object>} Resultado da sincronização
 */
export const syncPasswordAcrossContexts = async (email, newPasswordHash, options = {}) => {
  try {
    const organizationId = typeof options === 'string' ? options : options?.organizationId;
    const results = {
      organizationUsers: 0,
      clientUsers: 0,
      skipped: false,
      errors: []
    };

    if (!organizationId) {
      logger.warn(`⚠️ Sincronização de senha ignorada para ${email}: organizationId obrigatório para isolamento multi-tenant`);
      results.skipped = true;
      return results;
    }

    // Atualizar OrganizationUsers com este email dentro da mesma organização
    try {
      const [orgUpdateCount] = await OrganizationUser.update(
        { password: newPasswordHash },
        { 
          where: { email, organizationId, isActive: true },
          individualHooks: false // Evita re-hash da senha
        }
      );
      results.organizationUsers = orgUpdateCount;
      logger.info(`✅ Sincronizados ${orgUpdateCount} OrganizationUser(s) para ${email} na org ${organizationId}`);
    } catch (error) {
      logger.error('Erro ao sincronizar OrganizationUsers:', error);
      results.errors.push({ type: 'organization', error: error.message });
    }

    // Atualizar ClientUsers com este email dentro da mesma organização
    try {
      const [clientUpdateCount] = await ClientUser.update(
        { password: newPasswordHash },
        { 
          where: { email, organizationId, isActive: true },
          individualHooks: false // Evita re-hash da senha
        }
      );
      results.clientUsers = clientUpdateCount;
      logger.info(`✅ Sincronizados ${clientUpdateCount} ClientUser(s) para ${email} na org ${organizationId}`);
    } catch (error) {
      logger.error('Erro ao sincronizar ClientUsers:', error);
      results.errors.push({ type: 'client', error: error.message });
    }

    const totalSynced = results.organizationUsers + results.clientUsers;
    logger.info(`🔄 Sincronização de senha concluída para ${email} (org ${organizationId}): ${totalSynced} contexto(s) atualizados`);

    return results;
  } catch (error) {
    logger.error('Erro na sincronização de senha:', error);
    throw error;
  }
};

/**
 * Sincroniza a senha entre contextos de um usuário dentro da mesma organização (versão com senha em texto)
 * @param {string} email - Email do usuário
 * @param {string} plainPassword - Senha em texto plano
 * @param {Object} [options] - Opções de escopo ({ organizationId })
 * @returns {Promise<Object>} Resultado da sincronização
 */
export const syncPasswordAcrossContextsPlain = async (email, plainPassword, options = {}) => {
  const bcrypt = await import('bcryptjs');
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(plainPassword, salt);
  
  return syncPasswordAcrossContexts(email, passwordHash, options);
};
