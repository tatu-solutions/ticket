import { useMemo, useState } from 'react';
import {
  MessageCircle,
  Paperclip,
  Lock,
  Globe,
  Filter,
  Download,
  Eye,
  ArrowUpDown
} from 'lucide-react';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { sanitizeHtml } from '../utils/sanitizeHtml';

const ActivityTimeline = ({
  ticket,
  handleDownloadAttachment,
  onPreviewAttachment,
  formatFileSize
}) => {
  const [activeFilter, setActiveFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('asc'); // Cronológico por defeito (conversa natural)

  const allActivities = useMemo(() => {
    const comments = Array.isArray(ticket?.comments) ? ticket.comments : [];
    const mapped = comments.map((comment) => {
      const author =
        comment.authorOrgUser ||
        comment.authorClientUser ||
        comment.authorUser ||
        comment.author ||
        comment.user ||
        { name: 'Sistema' };

      const isClientAuthor =
        Boolean(comment.authorClientUser) ||
        comment.authorType === 'client' ||
        String(author?.role || '').startsWith('client-');

      return {
        id: `comment-${comment.id}`,
        type: 'comment',
        isInternal: Boolean(comment.isInternal),
        hasAttachments: Array.isArray(comment.attachments) && comment.attachments.length > 0,
        isClientAuthor,
        timestamp: new Date(comment.createdAt),
        user: author,
        data: comment
      };
    });

    return mapped.sort((a, b) =>
      sortOrder === 'asc'
        ? a.timestamp.getTime() - b.timestamp.getTime()
        : b.timestamp.getTime() - a.timestamp.getTime()
    );
  }, [ticket?.comments, sortOrder]);

  const counts = useMemo(() => {
    const publicCount = allActivities.filter((a) => !a.isInternal).length;
    const internalCount = allActivities.filter((a) => a.isInternal).length;
    const attachmentCount = allActivities.filter((a) => a.hasAttachments).length;
    return {
      all: allActivities.length,
      public: publicCount,
      internal: internalCount,
      attachments: attachmentCount
    };
  }, [allActivities]);

  const activities = useMemo(() => {
    if (activeFilter === 'public') return allActivities.filter((a) => !a.isInternal);
    if (activeFilter === 'internal') return allActivities.filter((a) => a.isInternal);
    if (activeFilter === 'attachments') return allActivities.filter((a) => a.hasAttachments);
    return allActivities;
  }, [allActivities, activeFilter]);

  const filters = [
    { id: 'all', label: 'Tudo', count: counts.all, icon: Filter },
    { id: 'public', label: 'Públicas', count: counts.public, icon: Globe },
    { id: 'internal', label: 'Notas Internas', count: counts.internal, icon: Lock },
    { id: 'attachments', label: 'Com Anexos', count: counts.attachments, icon: Paperclip }
  ];

  return (
    <div className="space-y-4">
      {/* Filtros reais + Controlo de ordem cronológica */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {filters.map((filter) => {
            const Icon = filter.icon;
            const active = activeFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveFilter(filter.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                  active
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{filter.label}</span>
                <span
                  className={`px-1.5 py-0.5 text-[11px] rounded-full ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {filter.count}
                </span>
              </button>
            );
          })}
        </div>

        {allActivities.length > 1 && (
          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            title="Alternar ordem da conversa"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            {sortOrder === 'asc' ? 'Mais antigos primeiro' : 'Mais recentes primeiro'}
          </button>
        )}
      </div>

      {/* Timeline */}
      <div className="space-y-4">
        {activities.length === 0 ? (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400 bg-gray-50/70 dark:bg-gray-900/30 rounded-lg border border-dashed border-gray-200 dark:border-gray-700">
            <MessageCircle className="w-8 h-8 mx-auto mb-2 text-gray-400" />
            <p className="text-sm">
              {allActivities.length === 0
                ? 'Ainda não existem mensagens neste ticket.'
                : 'Nenhuma atividade corresponde a este filtro.'}
            </p>
          </div>
        ) : (
          activities.map((activity) => {
            const safeHtml = sanitizeHtml(activity.data?.content || '');
            return (
              <div key={activity.id} className="flex gap-3">
                {/* Avatar / Icon */}
                <div
                  className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                    activity.isInternal
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                      : activity.isClientAuthor
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300'
                  }`}
                >
                  {activity.isInternal ? (
                    <Lock className="w-4 h-4" />
                  ) : (
                    <MessageCircle className="w-4 h-4" />
                  )}
                </div>

                {/* Bubble */}
                <div
                  className={`flex-1 rounded-xl p-4 border ${
                    activity.isInternal
                      ? 'bg-amber-50/80 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700'
                      : 'bg-gray-50 dark:bg-gray-700/40 border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-gray-900 dark:text-gray-100">
                        {activity.user?.name || 'Sistema'}
                      </span>
                      {activity.isInternal ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-200/80 text-amber-900 dark:bg-amber-800/60 dark:text-amber-200 text-xs font-medium rounded-full">
                          <Lock className="w-3 h-3" />
                          Nota Interna
                        </span>
                      ) : activity.isClientAuthor ? (
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-xs font-medium rounded-full">
                          Cliente
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 text-xs font-medium rounded-full">
                          Equipa
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {format(activity.timestamp, "dd/MM/yyyy 'às' HH:mm", { locale: pt })}
                    </span>
                  </div>

                  <div
                    className="ticket-description-view text-sm text-gray-800 dark:text-gray-200"
                    dangerouslySetInnerHTML={{ __html: safeHtml }}
                  />

                  {/* Anexos do Comentário - inline com Preview e Download */}
                  {activity.hasAttachments && (
                    <div className="mt-3 pt-3 border-t border-gray-200/80 dark:border-gray-600/80">
                      <div className="flex items-center gap-1.5 mb-2">
                        <Paperclip className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-400">
                          Anexos ({activity.data.attachments.length})
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activity.data.attachments.map((attachment) => {
                          const fileName = attachment.originalName || attachment.filename;
                          return (
                            <div
                              key={attachment.id}
                              className="flex items-center gap-2 p-2 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-600 hover:border-primary-500 dark:hover:border-primary-500 transition-colors"
                            >
                              <Paperclip className="w-4 h-4 text-gray-400 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-200 truncate">
                                  {fileName}
                                </p>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                  {formatFileSize ? formatFileSize(attachment.size) : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {onPreviewAttachment && (
                                  <button
                                    type="button"
                                    onClick={() => onPreviewAttachment(attachment)}
                                    className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
                                    title="Pré-visualizar"
                                    aria-label={`Pré-visualizar ${fileName}`}
                                  >
                                    <Eye className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDownloadAttachment?.(attachment.id, fileName)}
                                  className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
                                  title="Descarregar"
                                  aria-label={`Descarregar ${fileName}`}
                                >
                                  <Download className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default ActivityTimeline;
