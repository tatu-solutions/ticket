import Direction from '../modules/directions/directionModel.js';
import Department from '../modules/departments/departmentModel.js';
import Section from '../modules/sections/sectionModel.js';
import Organization from '../modules/organizations/organizationModel.js';
import logger from '../config/logger.js';

/**
 * Email Router Service
 * Routes incoming emails to the appropriate organizational unit based on destination email
 */
class EmailRouterService {
  /**
   * Find organizational unit by email address
   * Searches in order: Sections, Departments, Directions
   * @param {string} email - Destination email address
   * @param {string} organizationId - Organization ID
   * @returns {Promise<{type: string, unit: Object}|null>} - Returns {type, unit} or null if no match
   */
  async findOrganizationalUnitByEmail(email, organizationId) {
    try {
      // If email is null or empty, return null
      if (!email || email.trim() === '') {
        logger.debug('Email is empty, returning null');
        return null;
      }

      // Normalize email to lowercase for case-insensitive comparison
      const normalizedEmail = email.trim().toLowerCase();

      logger.debug(`Searching for organizational unit with email: ${normalizedEmail} in organization: ${organizationId}`);

      // Search in order: Sections, Departments, Directions
      // This allows more specific units to take precedence

      // 1. Check Sections first (most specific)
      const section = await Section.findOne({
        where: {
          organizationId,
          email: normalizedEmail
        }
      });

      if (section) {
        logger.info(`Found Section with email ${normalizedEmail}: ${section.name}`);
        return {
          type: 'section',
          unit: section
        };
      }

      // 2. Check Departments (intermediate level)
      const department = await Department.findOne({
        where: {
          organizationId,
          email: normalizedEmail
        }
      });

      if (department) {
        logger.info(`Found Department with email ${normalizedEmail}: ${department.name}`);
        return {
          type: 'department',
          unit: department
        };
      }

      // 3. Check Directions (highest level)
      const direction = await Direction.findOne({
        where: {
          organizationId,
          email: normalizedEmail
        }
      });

      if (direction) {
        logger.info(`Found Direction with email ${normalizedEmail}: ${direction.name}`);
        return {
          type: 'direction',
          unit: direction
        };
      }

      // No match found
      logger.warn(`No organizational unit found with email: ${normalizedEmail}`);
      return null;

    } catch (error) {
      logger.error('Error finding organizational unit by email:', error);
      throw error;
    }
  }

  /**
   * Resolve full organizational routing hierarchy across all recipient headers
   * (Delivered-To, X-Original-To, Envelope-To, To, Cc), prioritizing Section -> Department -> Direction.
   * @param {string[]} recipientEmails
   * @param {string} organizationId
   * @returns {Promise<{type: string, unit: Object, sectionId: string|null, departmentId: string|null, directionId: string|null, managerId: string|null, unitEmail: string, unitName: string}|null>}
   */
  async findOrganizationalUnitByRecipients(recipientEmails = [], organizationId) {
    if (!organizationId || !Array.isArray(recipientEmails) || recipientEmails.length === 0) {
      return null;
    }

    const normalized = [...new Set(
      recipientEmails
        .map((e) => (typeof e === 'string' ? e.trim().toLowerCase() : ''))
        .filter(Boolean)
    )];

    if (normalized.length === 0) return null;

    // Priorizar Secção -> Departamento -> Direção entre todos os destinatários
    for (const addr of normalized) {
      const section = await Section.findOne({ where: { organizationId, email: addr } });
      if (section) {
        let directionId = null;
        if (section.departmentId) {
          const dept = await Department.findByPk(section.departmentId, { attributes: ['id', 'directionId'] });
          directionId = dept?.directionId || null;
        }
        return {
          type: 'section',
          unit: section,
          sectionId: section.id,
          departmentId: section.departmentId || null,
          directionId,
          managerId: section.managerId || null,
          unitEmail: section.email,
          unitName: section.name,
        };
      }
    }

    for (const addr of normalized) {
      const department = await Department.findOne({ where: { organizationId, email: addr } });
      if (department) {
        return {
          type: 'department',
          unit: department,
          sectionId: null,
          departmentId: department.id,
          directionId: department.directionId || null,
          managerId: department.managerId || null,
          unitEmail: department.email,
          unitName: department.name,
        };
      }
    }

    for (const addr of normalized) {
      const direction = await Direction.findOne({ where: { organizationId, email: addr } });
      if (direction) {
        return {
          type: 'direction',
          unit: direction,
          sectionId: null,
          departmentId: null,
          directionId: direction.id,
          managerId: direction.managerId || null,
          unitEmail: direction.email,
          unitName: direction.name,
        };
      }
    }

    return null;
  }

  /**
   * Resolve the best Reply-To address for outbound emails related to a ticket:
   * Section.email -> Department.email -> Direction.email -> Organization settings.email.replyToEmail / fromEmail
   * @param {Object} ticket
   * @returns {Promise<string|null>}
   */
  async getTicketReplyToAddress(ticket) {
    try {
      if (!ticket) return null;

      if (ticket.sectionId) {
        const section = await Section.findByPk(ticket.sectionId, { attributes: ['id', 'email'] });
        if (section?.email) return section.email.trim().toLowerCase();
      }

      if (ticket.departmentId) {
        const dept = await Department.findByPk(ticket.departmentId, { attributes: ['id', 'email'] });
        if (dept?.email) return dept.email.trim().toLowerCase();
      }

      if (ticket.directionId) {
        const dir = await Direction.findByPk(ticket.directionId, { attributes: ['id', 'email'] });
        if (dir?.email) return dir.email.trim().toLowerCase();
      }

      if (ticket.organizationId) {
        const org = await Organization.findByPk(ticket.organizationId, { attributes: ['id', 'settings'] });
        const emailCfg = org?.settings?.email || {};
        if (emailCfg.replyToEmail) return emailCfg.replyToEmail.trim().toLowerCase();
        if (emailCfg.fromEmail) return emailCfg.fromEmail.trim().toLowerCase();
      }

      return null;
    } catch (error) {
      logger.warn('Erro ao resolver Reply-To da unidade organizacional:', error.message);
      return null;
    }
  }
}

export default new EmailRouterService();
