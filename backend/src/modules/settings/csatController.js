import { Ticket, Organization } from '../models/index.js';
import { verifyCsatToken, computeCsatStats } from '../../services/csatService.js';
import { escapeHtml } from '../../utils/emailInboundUtils.js';
import logger from '../../config/logger.js';

const renderCsatHtmlPage = ({ title, subtitle, ticket, rating, token, commentSaved = false, primaryColor = '#2563eb' }) => `
<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — T-Desk</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background: #f3f4f6; margin: 0; padding: 24px; color: #1f2937; }
    .card { max-width: 520px; margin: 40px auto; background: #fff; border-radius: 14px; box-shadow: 0 10px 25px rgba(0,0,0,0.08); overflow: hidden; }
    .header { background: ${primaryColor}; color: #fff; padding: 28px 24px; text-align: center; }
    .body { padding: 28px 24px; text-align: center; }
    .stars { font-size: 32px; letter-spacing: 4px; margin: 12px 0; color: #f59e0b; }
    textarea { width: 100%; box-sizing: border-box; padding: 12px; border: 1px solid #d1d5db; border-radius: 8px; font-family: inherit; font-size: 14px; margin-top: 12px; }
    button { margin-top: 14px; padding: 11px 22px; background: ${primaryColor}; color: #fff; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px; }
    .badge { display: inline-block; padding: 4px 12px; background: #ecfdf5; color: #065f46; border-radius: 999px; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1 style="margin:0; font-size:22px;">${escapeHtml(title)}</h1>
      <p style="margin:8px 0 0 0; opacity:0.9; font-size:14px;">Ticket #${escapeHtml(ticket?.ticketNumber || '')}</p>
    </div>
    <div class="body">
      ${rating ? `<div class="stars">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</div>` : ''}
      <p style="color:#4b5563; line-height:1.6;">${escapeHtml(subtitle)}</p>
      ${
        commentSaved
          ? '<p class="badge">✓ Comentário registado. Muito obrigado!</p>'
          : token && ticket
            ? `<form method="POST" action="/api/public/csat/${ticket.id}">
                 <input type="hidden" name="token" value="${escapeHtml(token)}" />
                 <input type="hidden" name="rating" value="${rating}" />
                 <textarea name="comment" rows="3" placeholder="Deseja deixar algum comentário adicional? (opcional)"></textarea>
                 <button type="submit">Enviar Comentário</button>
               </form>`
            : ''
      }
    </div>
  </div>
</body>
</html>
`;

/**
 * GET /api/public/csat/:ticketId?rating=1..5&token=...
 * Regista avaliação CSAT de 1 clique a partir do email sem exigir login.
 */
export const handlePublicCsatRating = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const rating = parseInt(req.query.rating, 10);
    const token = String(req.query.token || '');

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).send(
        renderCsatHtmlPage({
          title: 'Avaliação inválida',
          subtitle: 'A nota deve estar entre 1 e 5 estrelas.',
        })
      );
    }

    const ticket = await Ticket.findByPk(ticketId);
    if (!ticket || !verifyCsatToken(ticket.id, ticket.organizationId, token)) {
      return res.status(401).send(
        renderCsatHtmlPage({
          title: 'Link inválido ou expirado',
          subtitle: 'Não foi possível validar este link de avaliação.',
        })
      );
    }

    const org = await Organization.findByPk(ticket.organizationId, { attributes: ['primaryColor'] });

    await ticket.update({
      metadata: {
        ...(ticket.metadata || {}),
        csat: {
          ...(ticket.metadata?.csat || {}),
          rating,
          ratedAt: new Date().toISOString(),
          source: 'email_1click',
        },
      },
    });

    logger.info(`⭐ Avaliação CSAT ${rating}/5 registada para ticket #${ticket.ticketNumber}`);

    return res.status(200).send(
      renderCsatHtmlPage({
        title: 'Obrigado pela sua avaliação!',
        subtitle: `Registámos a sua nota de ${rating}/5 estrelas para o atendimento "${ticket.subject}".`,
        ticket,
        rating,
        token,
        primaryColor: org?.primaryColor || '#2563eb',
      })
    );
  } catch (error) {
    logger.error('Erro ao registar avaliação CSAT:', error);
    return res.status(500).send(
      renderCsatHtmlPage({
        title: 'Erro inesperado',
        subtitle: 'Não foi possível gravar a sua avaliação neste momento.',
      })
    );
  }
};

/**
 * POST /api/public/csat/:ticketId
 * Grava comentário opcional do cliente após a avaliação em 1 clique.
 */
export const handlePublicCsatComment = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const token = String(req.body?.token || '');
    const rating = parseInt(req.body?.rating, 10) || 5;
    const comment = String(req.body?.comment || '').trim().slice(0, 1000);

    const ticket = await Ticket.findByPk(ticketId);
    if (!ticket || !verifyCsatToken(ticket.id, ticket.organizationId, token)) {
      return res.status(401).send(
        renderCsatHtmlPage({
          title: 'Link inválido',
          subtitle: 'Não foi possível validar o token desta avaliação.',
        })
      );
    }

    const org = await Organization.findByPk(ticket.organizationId, { attributes: ['primaryColor'] });

    await ticket.update({
      metadata: {
        ...(ticket.metadata || {}),
        csat: {
          ...(ticket.metadata?.csat || {}),
          rating: ticket.metadata?.csat?.rating || Math.min(Math.max(rating, 1), 5),
          comment,
          ratedAt: ticket.metadata?.csat?.ratedAt || new Date().toISOString(),
        },
      },
    });

    return res.status(200).send(
      renderCsatHtmlPage({
        title: 'Feedback recebido!',
        subtitle: 'A sua opinião ajuda a nossa equipa a melhorar continuamente.',
        ticket,
        rating: ticket.metadata?.csat?.rating || rating,
        commentSaved: true,
        primaryColor: org?.primaryColor || '#2563eb',
      })
    );
  } catch (error) {
    logger.error('Erro ao gravar comentário CSAT:', error);
    return res.status(500).send(
      renderCsatHtmlPage({
        title: 'Erro inesperado',
        subtitle: 'Não foi possível gravar o seu comentário.',
      })
    );
  }
};

/**
 * GET /api/settings/email/csat-stats (Autenticado - Portal Organização)
 */
export const getOrganizationCsatStats = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user?.organizationId;
    const tickets = await Ticket.findAll({
      where: { organizationId },
      attributes: ['id', 'ticketNumber', 'subject', 'metadata', 'updatedAt'],
      order: [['updatedAt', 'DESC']],
      limit: 500,
    });

    const stats = computeCsatStats(tickets);
    res.json({ success: true, stats });
  } catch (error) {
    logger.error('Erro ao calcular estatísticas CSAT:', error);
    next(error);
  }
};

/**
 * POST /api/tickets/:ticketId/csat (Autenticado - Portal Cliente)
 * Permite ao cliente avaliar o atendimento diretamente no portal.
 */
export const submitAuthenticatedCsat = async (req, res, next) => {
  try {
    const { ticketId } = req.params;
    const rating = parseInt(req.body?.rating, 10);
    const comment = String(req.body?.comment || '').trim().slice(0, 1000);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        error: 'A avaliação deve ser um número inteiro entre 1 e 5.'
      });
    }

    const ticket = await Ticket.findOne({
      where: {
        id: ticketId,
        organizationId: req.user.organizationId
      }
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        error: 'Ticket não encontrado'
      });
    }

    const isClientActor = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');
    if (isClientActor && (!req.user.clientId || ticket.clientId !== req.user.clientId)) {
      return res.status(403).json({
        success: false,
        error: 'Sem permissão para avaliar este ticket'
      });
    }

    const csatData = {
      ...(ticket.metadata?.csat || {}),
      rating,
      comment,
      ratedAt: new Date().toISOString(),
      ratedByUserId: req.user.id,
      source: 'portal'
    };

    await ticket.update({
      metadata: {
        ...(ticket.metadata || {}),
        csat: csatData
      }
    }, { silent: true });

    res.json({
      success: true,
      message: 'Avaliação registada com sucesso! Obrigado pelo seu feedback.',
      csat: csatData
    });
  } catch (error) {
    logger.error('Erro ao registar avaliação CSAT autenticada:', error);
    next(error);
  }
};

export default {
  handlePublicCsatRating,
  handlePublicCsatComment,
  getOrganizationCsatStats,
  submitAuthenticatedCsat,
};
