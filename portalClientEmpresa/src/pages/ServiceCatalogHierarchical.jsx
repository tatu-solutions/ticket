import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import KbDeflectionBanner from '../components/KbDeflectionBanner';
import {
  Search,
  ShoppingCart,
  Clock,
  Euro,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  CheckCircle,
  X,
  Loader2,
  AlertCircle,
  Box,
  Printer,
  Monitor,
  Wifi,
  Database,
  Server,
  HardDrive,
  Mail,
  Phone,
  Settings,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Home,
  FolderOpen,
  Package,
  Users,
  Briefcase,
  Building,
  Wrench,
  Cpu,
  Cloud,
  Shield,
  Headphones,
  FileText,
  Layers,
  Zap,
  Upload,
  Download,
  Paperclip,
  AlertTriangle,
  Calendar,
  // Segurança e Acesso
  Lock,
  Key,
  Eye,
  EyeOff,
  Unlock,
  // Outros comuns
  Globe,
  XCircle,
  MessageSquare,
  Bell,
  Bookmark,
  Star,
  Heart,
  ThumbsUp,
  RefreshCw,
  RotateCcw,
  Trash2,
  Edit,
  Plus,
  Minus,
  Filter,
  MoreHorizontal,
  MoreVertical,
  User,
  UserPlus,
  UserMinus,
  UserCheck,
  Folder,
  File,
  Image,
  Video,
  Music,
  Camera,
  Smartphone,
  Tablet,
  Laptop,
  Monitor as Desktop,
  Tv,
  Bluetooth,
  Cast,
  Radio,
  Rss,
  Share2,
  Link,
  CreditCard,
  DollarSign,
  ShoppingBag,
  Tag,
  Gift,
  Map,
  MapPin,
  Navigation,
  Compass,
  Sun,
  Moon,
  CloudRain,
  Thermometer,
  Activity,
  BarChart2,
  PieChart,
  TrendingUp,
  TrendingDown
} from 'lucide-react';
import api, { ticketService } from '../services/api';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import WatchersField from '../components/WatchersField';
import RichTextEditor from '../components/RichTextEditor';
import { usePermissions } from '../hooks/usePermissions';
import { formatSlaDuration, getCategoryGradientProps } from '../utils/ticketDisplay';

const ServiceCatalogHierarchical = () => {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const canCreateGenericTicket = can('tickets', 'create');
  // Estados de navegação
  const [navigationLevel, setNavigationLevel] = useState('categories'); // 'categories', 'subcategories', 'items'
  const [rootCategories, setRootCategories] = useState([]);
  const [popularItems, setPopularItems] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [items, setItems] = useState([]);

  // Estados de seleção - agora suporta múltiplos níveis
  const [selectedRootCategory, setSelectedRootCategory] = useState(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [navigationPath, setNavigationPath] = useState([]); // Array de categorias navegadas

  // Estados de UI
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [formData, setFormData] = useState({});
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [userPriority, setUserPriority] = useState('');
  const [expectedResolutionTime, setExpectedResolutionTime] = useState('');
  const [watchers, setWatchers] = useState([]); // Emails para notificar

  // Modal de Pedido Genérico fora do Catálogo
  const [showGenericModal, setShowGenericModal] = useState(false);
  const [genericForm, setGenericForm] = useState({
    subject: '',
    description: '',
    priority: 'media',
    type: 'suporte'
  });
  const [genericAttachments, setGenericAttachments] = useState([]);
  const [genericWatchers, setGenericWatchers] = useState([]);
  const [genericSubmitting, setGenericSubmitting] = useState(false);

  useEffect(() => {
    loadRootCategories();
    loadPopularItems();
  }, []);

  // Pesquisa server-side debounced no catálogo acessível ao cliente
  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const response = await api.get('/catalog/items', {
          params: { search: trimmed }
        });
        if (!cancelled) {
          setSearchResults(response.data?.items || []);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Erro ao pesquisar catálogo:', error);
          setSearchResults([]);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchTerm]);

  const resetRequestModalState = () => {
    setFormData({});
    setFormErrors({});
    setAttachments([]);
    setIsDraggingFiles(false);
    setShowOptionalFields(false);
    setAdditionalDetails('');
    setUserPriority('');
    setExpectedResolutionTime('');
    setWatchers([]);
  };

  const openGenericTicketModal = (prefillSubject = '') => {
    setGenericForm({
      subject: prefillSubject || '',
      description: '',
      priority: 'media',
      type: 'suporte'
    });
    setGenericAttachments([]);
    setGenericWatchers([]);
    setShowGenericModal(true);
  };

  const closeGenericTicketModal = () => {
    setShowGenericModal(false);
    setGenericForm({ subject: '', description: '', priority: 'media', type: 'suporte' });
    setGenericAttachments([]);
    setGenericWatchers([]);
  };

  const closeRequestModal = () => {
    setShowRequestModal(false);
    setSelectedItem(null);
    resetRequestModalState();
  };

  const formatDeliveryTime = (hours, compact = false) => {
    const numHours = Number(hours);
    if (!Number.isFinite(numHours) || numHours <= 0) return null;
    if (numHours < 24) {
      return compact ? `${numHours}h` : `${numHours} ${numHours === 1 ? 'hora' : 'horas'}`;
    }
    const days = Math.ceil(numHours / 24);
    return compact ? `${days}d` : `${days} ${days === 1 ? 'dia' : 'dias'}`;
  };

  const formatEstimatedCost = (cost, currency) => {
    const numCost = Number(cost);
    if (!Number.isFinite(numCost) || numCost <= 0) return null;
    const cur = String(currency || 'AOA').toUpperCase();
    if (cur === 'EUR') return `€${numCost.toFixed(2)}`;
    if (cur === 'USD') return `$${numCost.toFixed(2)}`;
    return `${numCost.toFixed(2)} ${cur}`;
  };

  // ===== FUNÇÕES DE CARREGAMENTO =====

  const loadPopularItems = async () => {
    try {
      const response = await api.get('/catalog/portal/popular', { params: { limit: 6 } });
      setPopularItems(response.data?.items || []);
    } catch (error) {
      console.error('Erro ao carregar serviços populares:', error);
    }
  };

  const loadRootCategories = async () => {
    setLoading(true);
    try {
      const response = await api.get('/catalog/portal/categories');
      console.log('📁 Resposta da API:', response.data);

      const categories = response.data.categories || [];

      // A API retorna estrutura hierárquica com subcategories aninhadas
      // Categorias raiz já são o nível principal
      const roots = categories.map(cat => ({
        ...cat,
        subcategoryCount: cat.subcategories?.length || 0
      }));

      console.log('📁 Categorias raiz:', roots);
      setRootCategories(roots);
    } catch (error) {
      console.error('❌ Erro ao carregar categorias:', error);
      toast.error('Erro ao carregar catálogo');
    } finally {
      setLoading(false);
    }
  };

  const loadSubcategories = async (categoryId) => {
    setLoading(true);
    try {
      // Procurar a categoria em toda a árvore (não apenas nas raízes)
      const findCategoryInTree = (categories, id) => {
        for (const cat of categories) {
          if (cat.id === id) return cat;
          if (cat.subcategories?.length > 0) {
            const found = findCategoryInTree(cat.subcategories, id);
            if (found) return found;
          }
        }
        return null;
      };

      const selectedCategory = findCategoryInTree(rootCategories, categoryId);

      console.log(`🔍 Categoria selecionada:`, selectedCategory);

      if (selectedCategory && selectedCategory.subcategories) {
        const subs = selectedCategory.subcategories.map(sub => ({
          ...sub,
          itemCount: sub.itemCount ?? 0
        }));

        setSubcategories(subs);
      } else {
        setSubcategories([]);
      }

      // SEMPRE carregar itens da categoria para mostrar junto com subcategorias
      console.log('📦 Carregando itens da categoria...');
      await loadItems(categoryId);
    } catch (error) {
      console.error('❌ Erro ao carregar subcategorias:', error);
      toast.error('Erro ao carregar subcategorias');
    } finally {
      setLoading(false);
    }
  };

  const loadItems = async (categoryId) => {
    setLoading(true);
    try {
      const response = await api.get(`/catalog/portal/categories/${categoryId}/items`);
      console.log('📦 Itens:', response.data);
      setItems(response.data.items || []);
    } catch (error) {
      console.error('❌ Erro ao carregar itens:', error);
      toast.error('Erro ao carregar serviços');
    } finally {
      setLoading(false);
    }
  };

  const loadItemDetails = async (itemId) => {
    try {
      resetRequestModalState();
      const response = await api.get(`/catalog/items/${itemId}`);
      setSelectedItem(response.data.item || response.data);
      setShowRequestModal(true);
    } catch (error) {
      console.error('❌ Erro ao carregar detalhes:', error);
      toast.error('Erro ao carregar detalhes do serviço');
    }
  };

  // ===== NAVEGAÇÃO =====

  const handleCategoryClick = async (category) => {
    console.log('🔍 Clicou na categoria raiz:', category.name);
    setSelectedRootCategory(category);
    setNavigationPath([category]); // Iniciar o path com a categoria raiz
    await loadSubcategories(category.id);
    // SEMPRE ir para nível 'subcategories' (que agora mostra subcategorias E itens)
    setNavigationLevel('subcategories');
  };

  const handleSubcategoryClick = async (subcategory) => {
    console.log('🔍 Clicou na subcategoria:', subcategory.name, subcategory.id);
    console.log('🔍 Subcategoria tem subcategorias?', subcategory.subcategories?.length || 0);
    
    // Adicionar ao path de navegação
    setNavigationPath(prev => [...prev, subcategory]);
    
    // Se a subcategoria tem subcategorias próprias, navegar para elas
    if (subcategory.subcategories && subcategory.subcategories.length > 0) {
      console.log('📁 Navegando para subcategorias de:', subcategory.name);
      setSelectedSubcategory(subcategory);
      setSubcategories(subcategory.subcategories);
      await loadItems(subcategory.id);
      // Manter no nível 'subcategories' para mostrar as sub-subcategorias
    } else {
      // Se não tem subcategorias, ir para o nível de itens
      console.log('📦 Navegando para itens de:', subcategory.name);
      setSelectedSubcategory(subcategory);
      setSubcategories([]);
      await loadItems(subcategory.id);
      setNavigationLevel('items');
    }
  };

  const handleBackToCategories = () => {
    setNavigationLevel('categories');
    setSelectedRootCategory(null);
    setSelectedSubcategory(null);
    setSubcategories([]);
    setItems([]);
    setNavigationPath([]);
  };

  const handleBackToSubcategories = () => {
    // Voltar um nível no path
    if (navigationPath.length > 1) {
      const newPath = navigationPath.slice(0, -1);
      const parentCategory = newPath[newPath.length - 1];
      
      setNavigationPath(newPath);
      setSelectedSubcategory(newPath.length > 1 ? parentCategory : null);
      
      // Carregar subcategorias do pai
      if (parentCategory.subcategories) {
        setSubcategories(parentCategory.subcategories);
      }
      loadItems(parentCategory.id);
      setNavigationLevel('subcategories');
    } else {
      // Voltar para categorias raiz
      handleBackToCategories();
    }
  };

  // ===== UPLOAD DE FICHEIROS (Multipart direto sem limite Base64 413) =====

  const appendSelectedFiles = (rawFiles, setter) => {
    const files = Array.from(rawFiles || []);
    const maxSize = 20 * 1024 * 1024; // 20MB via multipart

    const validEntries = [];
    for (const file of files) {
      if (file.size > maxSize) {
        toast.error(`Ficheiro ${file.name} excede o tamanho máximo de 20MB`);
        continue;
      }
      validEntries.push({
        file,
        name: file.name,
        size: file.size,
        type: file.type
      });
    }

    if (validEntries.length > 0) {
      setter((prev) => [...prev, ...validEntries]);
    }
  };

  const handleFileUpload = (e) => {
    appendSelectedFiles(e.target.files, setAttachments);
    e.target.value = '';
  };

  const handleDragOverFiles = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingFiles) setIsDraggingFiles(true);
  };

  const handleDragLeaveFiles = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
  };

  const handleDropFiles = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
    appendSelectedFiles(e.dataTransfer?.files, setAttachments);
  };

  const uploadFilesInBatches = async (ticketId, fileEntries) => {
    const rawFiles = fileEntries.map((entry) => entry.file).filter(Boolean);
    if (!ticketId || rawFiles.length === 0) return;

    // Endpoint /tickets/:id/upload aceita até 5 ficheiros por lote multipart
    for (let i = 0; i < rawFiles.length; i += 5) {
      const batch = rawFiles.slice(i, i + 5);
      await ticketService.uploadAttachments(ticketId, batch);
    }
  };

  const handleSubmitGenericTicket = async (e) => {
    e.preventDefault();
    if (genericSubmitting) return;

    const subject = genericForm.subject.trim();
    const plainDesc = genericForm.description.replace(/<[^>]*>/g, '').trim();
    if (subject.length < 5) {
      toast.error('O assunto deve ter pelo menos 5 caracteres.');
      return;
    }
    if (plainDesc.length < 10) {
      toast.error('Descreva o pedido com pelo menos 10 caracteres.');
      return;
    }

    setGenericSubmitting(true);
    try {
      const created = await ticketService.create({
        subject,
        description: genericForm.description,
        priority: genericForm.priority,
        type: genericForm.type,
        clientWatchers: genericWatchers
      });

      const createdTicket = created?.ticket || created?.data || created;
      if (createdTicket?.id && genericAttachments.length > 0) {
        try {
          await uploadFilesInBatches(createdTicket.id, genericAttachments);
        } catch (uploadErr) {
          console.error('Erro ao enviar anexos do pedido genérico:', uploadErr);
          toast.error('Pedido criado, mas alguns anexos não puderam ser enviados.');
        }
      }

      toast.success('Pedido genérico aberto com sucesso!');
      closeGenericTicketModal();
      if (createdTicket?.id) {
        navigate(`/tickets/${createdTicket.id}`);
      } else {
        navigate('/my-requests');
      }
    } catch (error) {
      console.error('Erro ao criar pedido genérico:', error);
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Erro ao abrir pedido genérico');
    } finally {
      setGenericSubmitting(false);
    }
  };

  const removeAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  // ===== SUBMIT REQUEST =====

  const validateCustomFields = () => {
    const errors = {};
    const fields = selectedItem?.customFields || [];

    for (const field of fields) {
      if (!field.required) continue;
      const val = formData[field.name];
      const fieldType = field.type || 'text';

      if (fieldType === 'multiselect') {
        if (!Array.isArray(val) || val.length === 0) {
          errors[field.name] = `Selecione pelo menos uma opção em "${field.label}"`;
        }
      } else if (fieldType === 'checkbox') {
        const hasOptions = Array.isArray(field.options) && field.options.length > 0;
        if (hasOptions) {
          if (!Array.isArray(val) || val.length === 0) {
            errors[field.name] = `Selecione pelo menos uma opção em "${field.label}"`;
          }
        } else if (!val) {
          errors[field.name] = `O campo "${field.label}" é obrigatório`;
        }
      } else if (fieldType === 'rating') {
        if (!val || Number(val) < 1) {
          errors[field.name] = `Selecione uma avaliação em "${field.label}"`;
        }
      } else if (val === undefined || val === null || String(val).trim() === '') {
        errors[field.name] = `O campo "${field.label}" é obrigatório`;
      }
    }

    return errors;
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (submitting || !selectedItem) return;

    const validationErrors = validateCustomFields();
    if (Object.keys(validationErrors).length > 0) {
      setFormErrors(validationErrors);
      toast.error('Por favor, preencha todos os campos obrigatórios');
      return;
    }

    setSubmitting(true);
    setFormErrors({});

    try {
      // Enviar pedido sem base64 gigante para evitar 413 Payload Too Large;
      // anexos reais são carregados via multipart em /tickets/:ticketId/upload logo a seguir.
      const payload = {
        catalogItemId: selectedItem.id,
        formData,
        additionalDetails,
        userPriority,
        expectedResolutionTime,
        attachments: [],
        clientWatchers: watchers // Incluir emails de observadores
      };

      const response = await api.post(
        `/catalog/requests`,
        payload
      );

      const createdTicketId = response.data?.ticket?.id || response.data?.data?.id || response.data?.id;
      if (createdTicketId && attachments.length > 0) {
        try {
          await uploadFilesInBatches(createdTicketId, attachments);
        } catch (uploadErr) {
          console.error('Erro ao enviar anexos via multipart:', uploadErr);
          toast.error('Solicitação registada, mas alguns anexos não puderam ser carregados.');
        }
      }

      if (response.data.requiresApproval) {
        toast.success('Solicitação enviada para aprovação!', { duration: 3000 });
        setTimeout(() => navigate(createdTicketId ? `/tickets/${createdTicketId}` : '/my-requests'), 1200);
      } else if (createdTicketId) {
        toast.success('Ticket criado com sucesso!', { duration: 3000 });
        setTimeout(() => navigate(`/tickets/${createdTicketId}`), 1200);
      } else {
        toast.success('Solicitação enviada!', { duration: 3000 });
        setTimeout(() => navigate('/my-requests'), 1200);
      }

      closeRequestModal();
    } catch (error) {
      console.error('❌ Erro ao enviar solicitação:', error);

      if (error.response?.data?.errors) {
        setFormErrors(error.response.data.errors);
        toast.error('Por favor, corrija os campos destacados');
      } else {
        toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao enviar solicitação');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ===== HELPERS =====

  const renderIcon = (iconName, className = "w-6 h-6") => {
    const icons = {
      // Hardware
      Box, Printer, Monitor, Wifi, Database, Server, HardDrive, Cpu,
      // Comunicação
      Mail, Phone, Headphones,
      // Organização
      Package, FolderOpen, FileText, Layers, Briefcase,
      // Pessoas e Admin
      Users, Building, Settings, Shield,
      // Ferramentas
      Wrench, Zap,
      // Cloud e Rede
      Cloud,
      // Segurança e Acesso
      Lock, Key, Eye, EyeOff, Unlock,
      // Outros comuns
      Globe, Calendar, Clock, AlertTriangle, CheckCircle, XCircle,
      MessageSquare, Bell, Bookmark, Star, Heart, ThumbsUp,
      Download, Upload, RefreshCw, RotateCcw, Trash2, Edit,
      Plus, Minus, Search, Filter, MoreHorizontal, MoreVertical,
      ChevronRight, ChevronLeft, ChevronUp, ChevronDown,
      ArrowRight, ArrowLeft, ArrowUp, ArrowDown,
      Home, User, UserPlus, UserMinus, UserCheck,
      Folder, File, Image, Video, Music, Camera,
      Smartphone, Tablet, Laptop, Desktop, Tv,
      Bluetooth, Cast, Radio, Rss, Share2, Link,
      CreditCard, DollarSign, ShoppingBag, Tag, Gift,
      Map, MapPin, Navigation, Compass,
      Sun, Moon, CloudRain, Thermometer,
      Activity, BarChart2, PieChart, TrendingUp, TrendingDown,
      // Fallback
      ShoppingCart
    };

    // Se não for um ícone válido do lucide-react, assumir que é emoji ou string
    if (!icons[iconName]) {
      // Se tem menos de 5 caracteres, provavelmente é emoji
      if (iconName && iconName.length < 5) {
        // Mapear tamanho de ícone para tamanho de texto
        const sizeMap = {
          'w-3': 'text-xs',
          'w-4': 'text-sm',
          'w-5': 'text-base',
          'w-6': 'text-lg',
          'w-8': 'text-2xl',
          'w-10': 'text-4xl'
        };
        const textSize = Object.keys(sizeMap).find(key => className.includes(key));
        const textClass = textSize ? sizeMap[textSize] : 'text-xl';

        return (
          <span className={`${textClass} flex items-center justify-center leading-none`}>
            {iconName}
          </span>
        );
      }
      // Fallback para ShoppingCart
      return <ShoppingCart className={className} />;
    }

    const IconComponent = icons[iconName];
    return <IconComponent className={className} />;
  };

  const getCategoryColor = (color) => {
    const colors = {
      blue: 'from-blue-500 to-blue-600',
      lightblue: 'from-blue-400 to-blue-500',
      darkblue: 'from-blue-600 to-blue-700',
      cyan: 'from-cyan-500 to-cyan-600',
      sky: 'from-sky-500 to-sky-600',
      green: 'from-green-500 to-green-600',
      purple: 'from-purple-500 to-purple-600',
      orange: 'from-orange-500 to-orange-600',
      red: 'from-red-500 to-red-600',
      indigo: 'from-indigo-500 to-indigo-600',
      pink: 'from-pink-500 to-pink-600',
      teal: 'from-teal-500 to-teal-600'
    };
    // Fallback para azul (cor do sistema) em vez de cinza
    return colors[color] || 'from-blue-500 to-blue-600';
  };

  const renderFormField = (field) => {
    const baseClasses = "w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent";
    const fieldType = field.type || 'text';
    const options = Array.isArray(field.options) ? field.options : [];
    const currentValue = formData[field.name];

    const normalizeOption = (option) => ({
      value: typeof option === 'object' ? option.value : option,
      label: typeof option === 'object' ? option.label : option,
    });

    const handleChange = (value) => {
      setFormData(prev => ({ ...prev, [field.name]: value }));
      if (formErrors[field.name]) {
        setFormErrors(prev => {
          const newErrors = { ...prev };
          delete newErrors[field.name];
          return newErrors;
        });
      }
    };

    const toggleArrayOption = (optionVal) => {
      const currentArr = Array.isArray(currentValue) ? currentValue : [];
      const exists = currentArr.includes(optionVal);
      const nextArr = exists
        ? currentArr.filter(item => item !== optionVal)
        : [...currentArr, optionVal];
      handleChange(nextArr);
    };

    const handleFieldFileChange = (e) => {
      const file = e.target.files?.[0];
      if (!file) {
        handleChange('');
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        toast.error(`Ficheiro ${file.name} excede o limite de 20MB`);
        return;
      }
      handleChange(file.name);
      setAttachments((prev) => [
        ...prev,
        {
          file,
          name: file.name,
          size: file.size,
          type: file.type
        }
      ]);
    };

    const renderInputControl = () => {
      switch (fieldType) {
        case 'textarea':
          return (
            <textarea
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              placeholder={field.placeholder}
              rows={4}
              className={baseClasses}
            />
          );

        case 'number':
          return (
            <input
              type="number"
              value={currentValue ?? ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              min={field.validation?.min}
              max={field.validation?.max}
              step={field.validation?.step || 'any'}
              placeholder={field.placeholder}
              className={baseClasses}
            />
          );

        case 'email':
          return (
            <input
              type="email"
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              placeholder={field.placeholder || 'exemplo@empresa.com'}
              className={baseClasses}
            />
          );

        case 'phone':
          return (
            <input
              type="tel"
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              placeholder={field.placeholder || '+244 9XX XXX XXX'}
              className={baseClasses}
            />
          );

        case 'url':
          return (
            <input
              type="url"
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              placeholder={field.placeholder || 'https://...'}
              className={baseClasses}
            />
          );

        case 'date':
          return (
            <input
              type="date"
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              className={baseClasses}
            />
          );

        case 'time':
          return (
            <input
              type="time"
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              className={baseClasses}
            />
          );

        case 'datetime':
          return (
            <input
              type="datetime-local"
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              className={baseClasses}
            />
          );

        case 'dropdown':
        case 'select':
          return (
            <select
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              className={baseClasses}
            >
              <option value="">Selecione...</option>
              {options.map((option) => {
                const { value, label } = normalizeOption(option);
                return (
                  <option key={value} value={value}>
                    {label}
                  </option>
                );
              })}
            </select>
          );

        case 'radio':
          return (
            <div className="space-y-2">
              {options.map((option) => {
                const { value, label } = normalizeOption(option);
                return (
                  <label
                    key={value}
                    className="flex items-center gap-2.5 px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/60"
                  >
                    <input
                      type="radio"
                      name={field.name}
                      value={value}
                      checked={currentValue === value}
                      onChange={() => handleChange(value)}
                      required={field.required}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-800 dark:text-gray-200">{label}</span>
                  </label>
                );
              })}
            </div>
          );

        case 'checkbox':
          if (options.length > 0) {
            const selectedArr = Array.isArray(currentValue) ? currentValue : [];
            return (
              <div className="space-y-2">
                {options.map((option) => {
                  const { value, label } = normalizeOption(option);
                  return (
                    <label
                      key={value}
                      className="flex items-center gap-2.5 px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/60"
                    >
                      <input
                        type="checkbox"
                        checked={selectedArr.includes(value)}
                        onChange={() => toggleArrayOption(value)}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-800 dark:text-gray-200">{label}</span>
                    </label>
                  );
                })}
              </div>
            );
          }
          return (
            <label className="flex items-center gap-2.5 px-3 py-2.5 border border-gray-200 dark:border-gray-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/60">
              <input
                type="checkbox"
                checked={Boolean(currentValue)}
                onChange={(e) => handleChange(e.target.checked)}
                className="rounded text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-800 dark:text-gray-200">
                {field.placeholder || 'Sim / Confirmar'}
              </span>
            </label>
          );

        case 'multiselect': {
          const selectedArr = Array.isArray(currentValue) ? currentValue : [];
          return (
            <div className="flex flex-wrap gap-2">
              {options.map((option) => {
                const { value, label } = normalizeOption(option);
                const isSelected = selectedArr.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => toggleArrayOption(value)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                      isSelected
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-blue-400'
                    }`}
                  >
                    {isSelected ? '✓ ' : ''}{label}
                  </button>
                );
              })}
            </div>
          );
        }

        case 'file':
          return (
            <div className="space-y-1.5">
              <input
                type="file"
                onChange={handleFieldFileChange}
                className="block w-full text-sm text-gray-700 dark:text-gray-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 dark:file:bg-blue-900/30 dark:file:text-blue-300 hover:file:bg-blue-100"
              />
              {currentValue && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  Ficheiro selecionado: {currentValue}
                </p>
              )}
            </div>
          );

        case 'currency':
          return (
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-500 dark:text-gray-400">
                Kz
              </span>
              <input
                type="number"
                step="0.01"
                min={field.validation?.min ?? 0}
                max={field.validation?.max}
                value={currentValue ?? ''}
                onChange={(e) => handleChange(e.target.value)}
                required={field.required}
                placeholder={field.placeholder || '0.00'}
                className={`${baseClasses} pl-10`}
              />
            </div>
          );

        case 'rating': {
          const maxStars = Number(field.validation?.max) || 5;
          const selectedRating = Number(currentValue) || 0;
          return (
            <div className="flex items-center gap-1.5">
              {Array.from({ length: maxStars }, (_, i) => i + 1).map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => handleChange(star)}
                  className="p-1 rounded hover:scale-110 transition-transform"
                  title={`${star} estrela${star > 1 ? 's' : ''}`}
                >
                  <Star
                    className={`w-6 h-6 ${
                      selectedRating >= star
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-gray-300 dark:text-gray-600'
                    }`}
                  />
                </button>
              ))}
              {selectedRating > 0 && (
                <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
                  {selectedRating}/{maxStars}
                </span>
              )}
            </div>
          );
        }

        case 'slider': {
          const min = Number(field.validation?.min ?? 0);
          const max = Number(field.validation?.max ?? 100);
          const step = Number(field.validation?.step ?? 1);
          const sliderVal = currentValue !== undefined && currentValue !== '' ? Number(currentValue) : min;
          return (
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={sliderVal}
                onChange={(e) => handleChange(Number(e.target.value))}
                className="flex-1 accent-blue-600"
              />
              <span className="min-w-[3rem] text-center px-2 py-1 text-sm font-semibold rounded bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">
                {sliderVal}
              </span>
            </div>
          );
        }

        case 'color':
          return (
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={currentValue || '#3b82f6'}
                onChange={(e) => handleChange(e.target.value)}
                className="h-10 w-16 p-1 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 cursor-pointer"
              />
              <input
                type="text"
                value={currentValue || ''}
                onChange={(e) => handleChange(e.target.value)}
                placeholder="#3b82f6"
                className={`${baseClasses} max-w-[160px] font-mono`}
              />
            </div>
          );

        case 'text':
        default:
          return (
            <input
              type="text"
              value={currentValue || ''}
              onChange={(e) => handleChange(e.target.value)}
              required={field.required}
              placeholder={field.placeholder}
              className={baseClasses}
            />
          );
      }
    };

    return (
      <div key={field.name} className="space-y-2">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          {field.label}
          {field.required && <span className="text-red-500 ml-1">*</span>}
        </label>

        {renderInputControl()}

        {formErrors[field.name] && (
          <p className="text-sm text-red-600 dark:text-red-400 flex items-center gap-1">
            <AlertCircle className="w-4 h-4" />
            {formErrors[field.name]}
          </p>
        )}

        {(field.helpText || field.description) && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {field.helpText || field.description}
          </p>
        )}
      </div>
    );
  };

  // ===== BREADCRUMB =====

  const renderBreadcrumb = () => {
    return (
      <div className="flex items-center gap-2 text-sm mb-6 flex-wrap">
        <button
          onClick={handleBackToCategories}
          className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
        >
          <Home className="w-4 h-4" />
          Catálogo
        </button>

        {navigationPath.map((cat, index) => {
          const isLast = index === navigationPath.length - 1;
          const isClickable = !isLast;
          
          return (
            <div key={cat.id} className="flex items-center gap-2">
              <ChevronRight className="w-4 h-4 text-gray-400" />
              {isClickable ? (
                <button
                  onClick={() => {
                    // Navegar para este nível
                    const newPath = navigationPath.slice(0, index + 1);
                    setNavigationPath(newPath);
                    if (index === 0) {
                      setSelectedSubcategory(null);
                      loadSubcategories(cat.id);
                    } else {
                      setSelectedSubcategory(cat);
                      setSubcategories(cat.subcategories || []);
                      loadItems(cat.id);
                    }
                    setNavigationLevel('subcategories');
                  }}
                  className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <FolderOpen className="w-4 h-4" />
                  {cat.name}
                </button>
              ) : (
                <span className="text-gray-900 dark:text-white font-medium flex items-center gap-1">
                  <FolderOpen className="w-4 h-4" />
                  {cat.name}
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // ===== RENDER =====

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-50 to-white dark:from-gray-800 dark:to-gray-900 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                Catálogo de Serviços
              </h1>
              {/* Breadcrumb ou Subtítulo */}
              {navigationLevel === 'categories' ? (
                <p className="text-gray-600 dark:text-gray-400 mt-2">
                  Solicite serviços e recursos de forma rápida e fácil
                </p>
              ) : (
                <div className="mt-3">
                  {renderBreadcrumb()}
                </div>
              )}
            </div>

            {/* Barra de Pesquisa Global do Catálogo */}
            <div className="w-full md:w-96 relative">
              <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Pesquisar serviços ou categorias..."
                className="w-full pl-11 pr-10 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  title="Limpar pesquisa"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* Resultados da Pesquisa Global */}
        {searchTerm.trim().length >= 2 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Resultados para "{searchTerm.trim()}" ({searchResults.length})
              </h2>
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
              >
                Voltar ao catálogo
              </button>
            </div>

            {searching ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              </div>
            ) : searchResults.length === 0 ? (
              <div className="text-center py-14 px-6 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 space-y-4">
                <Search className="w-12 h-12 text-gray-400 mx-auto" />
                <div>
                  <p className="text-gray-800 dark:text-gray-200 font-medium">
                    Nenhum serviço encontrado para &ldquo;{searchTerm.trim()}&rdquo;.
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                    Tente outros termos ou abra um pedido genérico descrevendo o que precisa.
                  </p>
                </div>
                {canCreateGenericTicket && (
                  <button
                    type="button"
                    onClick={() => openGenericTicketModal(searchTerm.trim())}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Não encontrou o que procura? Abrir Pedido Genérico
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {searchResults.map((item) => {
                  const formattedCost = formatEstimatedCost(item.estimatedCost, item.costCurrency);
                  const formattedDelivery = formatDeliveryTime(item.estimatedDeliveryTime);
                  return (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 hover:shadow-lg hover:border-blue-500 transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start gap-3 mb-3">
                          <div className="p-2.5 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                            {renderIcon(item.icon, "w-6 h-6 text-blue-600 dark:text-blue-400")}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="font-bold text-gray-900 dark:text-white truncate">{item.name}</h3>
                            {item.category?.name && (
                              <p className="text-xs text-gray-500 dark:text-gray-400">{item.category.name}</p>
                            )}
                          </div>
                        </div>
                        {item.shortDescription && (
                          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 line-clamp-2">
                            {item.shortDescription}
                          </p>
                        )}
                        <div className="flex gap-2 mb-4 flex-wrap">
                          {formattedDelivery && (
                            <span className="px-2 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-xs text-gray-600 dark:text-gray-300 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formattedDelivery}
                            </span>
                          )}
                          {item.sla?.resolutionTimeMinutes && (
                            <span className="px-2 py-0.5 bg-sky-100 dark:bg-sky-900/30 rounded text-xs text-sky-700 dark:text-sky-300 flex items-center gap-1">
                              <Zap className="w-3 h-3" />
                              SLA {formatSlaDuration(item.sla.resolutionTimeMinutes)}
                            </span>
                          )}
                          {formattedCost && (
                            <span className="px-2 py-0.5 bg-green-100 dark:bg-green-900/30 rounded text-xs text-green-700 dark:text-green-400">
                              {formattedCost}
                            </span>
                          )}
                          {item.requiresApproval && (
                            <span className="px-2 py-0.5 bg-orange-100 dark:bg-orange-900/30 rounded text-xs text-orange-600 dark:text-orange-400 flex items-center gap-1">
                              <Shield className="w-3 h-3" />
                              Requer aprovação
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => loadItemDetails(item.id)}
                        className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center justify-center gap-2 font-medium transition-colors"
                      >
                        Solicitar Serviço
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Loading */}
        {searchTerm.trim().length < 2 && loading && (
          <div className="flex justify-center items-center py-20">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          </div>
        )}

        {/* NÍVEL 1: Serviços Populares + Categorias Raiz */}
        {searchTerm.trim().length < 2 && !loading && navigationLevel === 'categories' && (
          <div className="space-y-8">
            {/* Secção: Serviços Populares */}
            {popularItems.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                    Serviços Populares
                  </h2>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Os mais solicitados
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {popularItems.map((pop) => {
                    const delivery = formatDeliveryTime(pop.estimatedDeliveryTime, true);
                    return (
                      <button
                        key={pop.id}
                        type="button"
                        onClick={() => loadItemDetails(pop.id)}
                        className="text-left bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4 hover:border-primary-500 hover:shadow-md transition-all flex items-start gap-3"
                      >
                        <div className="p-2.5 rounded-lg bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 shrink-0">
                          {renderIcon(pop.icon, "w-5 h-5")}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-sm text-gray-900 dark:text-white truncate">
                            {pop.name}
                          </h3>
                          {pop.shortDescription && (
                            <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-1 mt-0.5">
                              {pop.shortDescription}
                            </p>
                          )}
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            {delivery && (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {delivery}
                              </span>
                            )}
                            {pop.sla?.resolutionTimeMinutes && (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 inline-flex items-center gap-1">
                                <Zap className="w-3 h-3" />
                                SLA {formatSlaDuration(pop.sla.resolutionTimeMinutes)}
                              </span>
                            )}
                            {pop.requiresApproval && (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                                <Shield className="w-3 h-3" />
                                Aprovação
                              </span>
                            )}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-400 shrink-0 mt-1" />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {rootCategories.map((category) => {
                const gradient = getCategoryGradientProps(category.color);
                return (
                <button
                  key={category.id}
                  onClick={() => handleCategoryClick(category)}
                  className="group relative shadow-lg hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-2 text-left"
                  style={{ 
                    borderRadius: '16px', 
                    overflow: 'hidden',
                    height: '320px',
                    width: '100%'
                  }}
                >
                  {/* Background com gradiente real (hex ou nomeado) ou imagem */}
                  <div 
                    className={`relative ${category.imageUrl
                      ? 'bg-gray-900'
                      : gradient.className
                    } p-6 text-white flex flex-col`}
                    style={{ 
                      height: '320px', 
                      borderRadius: '16px',
                      ...(!category.imageUrl ? gradient.style : {})
                    }}
                  >

                    {/* Imagem de fundo se existir */}
                    {category.imageUrl && (
                      <div
                        className="absolute inset-0 bg-cover bg-center opacity-30 group-hover:opacity-40 transition-opacity"
                        style={{ backgroundImage: `url(${category.imageUrl})`, borderRadius: '16px' }}
                      />
                    )}

                    {/* Conteúdo */}
                    <div className="relative z-10 flex-1 flex flex-col h-full">
                      {/* Header com ícone */}
                      <div className="flex items-center justify-center mb-4">
                        <div 
                          className="p-4 bg-white/20 backdrop-blur-sm shadow-lg group-hover:bg-white/30 transition-colors"
                          style={{ borderRadius: '50%' }}
                        >
                          {renderIcon(category.icon, "w-8 h-8")}
                        </div>
                      </div>

                      {/* Título */}
                      <h3 className="text-xl font-bold mb-2 text-center">
                        {category.name}
                      </h3>
                      
                      {/* Descrição com altura fixa */}
                      <p className="text-white/90 text-sm leading-relaxed text-center flex-1 line-clamp-3">
                        {category.description || 'Explore os serviços disponíveis nesta categoria'}
                      </p>

                      {/* Footer com badges */}
                      <div className="mt-auto pt-4 border-t border-white/20 flex items-center justify-center">
                        <div className="flex gap-2 flex-wrap justify-center">
                          {category.itemCount > 0 && (
                            <span className="px-3 py-1 bg-white/20 backdrop-blur-sm rounded-full text-xs font-medium flex items-center gap-1">
                              <Package className="w-3 h-3" />
                              {category.itemCount} {category.itemCount === 1 ? 'serviço' : 'serviços'}
                            </span>
                          )}
                          {category.subcategoryCount > 0 && (
                            <span className="px-3 py-1 bg-white/20 backdrop-blur-sm rounded-full text-xs font-medium flex items-center gap-1">
                              <FolderOpen className="w-3 h-3" />
                              {category.subcategoryCount} {category.subcategoryCount === 1 ? 'subcategoria' : 'subcategorias'}
                            </span>
                          )}
                          {category.itemCount === 0 && category.subcategoryCount === 0 && (
                            <span className="px-3 py-1 bg-white/20 backdrop-blur-sm rounded-full text-xs font-medium">
                              Explorar
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
                );
              })}
            </div>

            {rootCategories.length === 0 && (
              <div className="text-center py-20">
                <FolderOpen className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600 dark:text-gray-400">
                  Nenhuma categoria disponível no momento
                </p>
              </div>
            )}
          </div>
        )}

        {/* NÍVEL 2: Subcategorias E Itens da Categoria */}
        {searchTerm.trim().length < 2 && !loading && navigationLevel === 'subcategories' && (
          <div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Renderizar Subcategorias */}
              {subcategories.map((subcategory) => (
                <button
                  key={subcategory.id}
                  onClick={() => handleSubcategoryClick(subcategory)}
                  className="group relative bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden hover:border-blue-500 dark:hover:border-blue-500 hover:shadow-lg transition-all transform hover:-translate-y-1 flex flex-col"
                >
                  {/* Badge de Subcategoria */}
                  <div className="absolute top-2 right-2 z-10">
                    <span className="px-2 py-1 bg-blue-500/90 text-white rounded-md text-xs font-medium flex items-center gap-1">
                      <FolderOpen className="w-3 h-3" />
                      Subcategoria
                    </span>
                  </div>

                  {/* Imagem ou ícone de topo */}
                  {subcategory.imageUrl ? (
                    <div className="relative h-32 bg-gray-100 dark:bg-gray-700 overflow-hidden">
                      <img
                        src={subcategory.imageUrl}
                        alt={subcategory.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                    </div>
                  ) : (
                    <div className="h-32 bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 flex items-center justify-center">
                      <div className="p-3 bg-white/50 dark:bg-black/20 rounded-lg">
                        {renderIcon(subcategory.icon, "w-8 h-8 text-blue-600 dark:text-blue-400")}
                      </div>
                    </div>
                  )}

                  {/* Conteúdo */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-bold text-gray-900 dark:text-white mb-2 text-center group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {subcategory.name}
                      </h3>
                      <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2 text-center mb-3 min-h-[32px]">
                        {subcategory.description || '\u00A0'}
                      </p>
                    </div>

                    {/* Badge de itens */}
                    <div className="flex justify-center">
                      {subcategory.itemCount > 0 ? (
                        <span className="px-3 py-1 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full text-xs font-medium flex items-center gap-1">
                          <Package className="w-3 h-3" />
                          {subcategory.itemCount} {subcategory.itemCount === 1 ? 'item' : 'itens'}
                        </span>
                      ) : (
                        <span className="invisible">placeholder</span>
                      )}
                    </div>
                  </div>
                </button>
              ))}

              {/* Renderizar Itens da Categoria */}
              {items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => loadItemDetails(item.id)}
                  className="group relative bg-white dark:bg-gray-800 border-2 border-green-200 dark:border-green-700 rounded-lg overflow-hidden hover:border-green-500 dark:hover:border-green-500 hover:shadow-lg transition-all transform hover:-translate-y-1 flex flex-col"
                >
                  {/* Badge de Item/Serviço */}
                  <div className="absolute top-2 right-2 z-10">
                    <span className="px-2 py-1 bg-green-500/90 text-white rounded-md text-xs font-medium flex items-center gap-1">
                      <Package className="w-3 h-3" />
                      Serviço
                    </span>
                  </div>

                  {/* Imagem ou ícone de topo */}
                  {item.imageUrl ? (
                    <div className="relative h-32 bg-gray-100 dark:bg-gray-700 overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                    </div>
                  ) : (
                    <div className="h-32 bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-800/20 flex items-center justify-center">
                      <div className="p-3 bg-white/50 dark:bg-black/20 rounded-lg">
                        {renderIcon(item.icon, "w-8 h-8 text-green-600 dark:text-green-400")}
                      </div>
                    </div>
                  )}

                  {/* Conteúdo */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-bold text-gray-900 dark:text-white mb-2 text-center group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors">
                        {item.name}
                      </h3>
                      <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2 text-center mb-3 min-h-[32px]">
                        {item.shortDescription || '\u00A0'}
                      </p>
                    </div>

                    {/* Badges de info */}
                    <div className="flex justify-center gap-1 flex-wrap">
                      {formatDeliveryTime(item.estimatedDeliveryTime, true) && (
                        <span className="px-2 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-xs text-gray-600 dark:text-gray-400">
                          <Clock className="w-3 h-3 inline mr-0.5" />
                          {formatDeliveryTime(item.estimatedDeliveryTime, true)}
                        </span>
                      )}
                      {item.sla?.resolutionTimeMinutes && (
                        <span className="px-2 py-0.5 bg-sky-100 dark:bg-sky-900/30 rounded text-xs text-sky-700 dark:text-sky-300">
                          SLA {formatSlaDuration(item.sla.resolutionTimeMinutes)}
                        </span>
                      )}
                      {item.requiresApproval && (
                        <span className="px-2 py-0.5 bg-orange-100 dark:bg-orange-900/30 rounded text-xs text-orange-600 dark:text-orange-400">
                          <Shield className="w-3 h-3 inline" />
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {subcategories.length === 0 && items.length === 0 && (
              <div className="text-center py-20">
                <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600 dark:text-gray-400 mb-4">
                  Esta categoria não possui conteúdo disponível
                </p>
                <button
                  onClick={handleBackToCategories}
                  className="text-blue-600 hover:underline"
                >
                  Voltar para categorias
                </button>
              </div>
            )}
          </div>
        )}

        {/* NÍVEL 3: Itens/Serviços */}
        {searchTerm.trim().length < 2 && !loading && navigationLevel === 'items' && (
          <div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="group bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden hover:shadow-2xl hover:border-blue-500 transition-all transform hover:-translate-y-1"
                >
                  {/* Imagem ou header */}
                  {item.imageUrl ? (
                    <div className="relative h-40 bg-gray-100 dark:bg-gray-700 overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                      />
                      <div className="absolute top-3 right-3">
                        <div className="p-2 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-lg shadow-lg">
                          {renderIcon(item.icon, "w-5 h-5 text-blue-600 dark:text-blue-400")}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="h-3 bg-gradient-to-r from-blue-500 to-blue-600" />
                  )}

                  <div className="p-6">
                    {/* Header com ícone (se não houver imagem) */}
                    {!item.imageUrl && (
                      <div className="flex items-start gap-3 mb-4">
                        <div className="p-2.5 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                          {renderIcon(item.icon, "w-6 h-6 text-blue-600 dark:text-blue-400")}
                        </div>
                        <div className="flex-1">
                          <h3 className="font-bold text-gray-900 dark:text-white text-lg group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {item.name}
                          </h3>
                        </div>
                      </div>
                    )}

                    {/* Título (se houver imagem) */}
                    {item.imageUrl && (
                      <h3 className="font-bold text-gray-900 dark:text-white text-lg mb-3 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {item.name}
                      </h3>
                    )}

                    {/* Descrição */}
                    {item.shortDescription && (
                      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 line-clamp-2 leading-relaxed">
                        {item.shortDescription}
                      </p>
                    )}

                    {/* Badges de info */}
                    {(formatEstimatedCost(item.estimatedCost, item.costCurrency) || formatDeliveryTime(item.estimatedDeliveryTime) || item.sla?.resolutionTimeMinutes || item.requiresApproval) && (
                      <div className="flex gap-2 mb-4 flex-wrap">
                        {formatDeliveryTime(item.estimatedDeliveryTime) && (
                          <span className="px-2.5 py-1 bg-gray-100 dark:bg-gray-700 rounded-md text-xs font-medium text-gray-700 dark:text-gray-300 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDeliveryTime(item.estimatedDeliveryTime)}
                          </span>
                        )}
                        {item.sla?.resolutionTimeMinutes && (
                          <span className="px-2.5 py-1 bg-sky-100 dark:bg-sky-900/30 rounded-md text-xs font-medium text-sky-700 dark:text-sky-300 flex items-center gap-1">
                            <Zap className="w-3 h-3" />
                            SLA {formatSlaDuration(item.sla.resolutionTimeMinutes)}
                          </span>
                        )}
                        {formatEstimatedCost(item.estimatedCost, item.costCurrency) && (
                          <span className="px-2.5 py-1 bg-green-100 dark:bg-green-900/30 rounded-md text-xs font-medium text-green-700 dark:text-green-400 flex items-center gap-1">
                            <CreditCard className="w-3 h-3" />
                            {formatEstimatedCost(item.estimatedCost, item.costCurrency)}
                          </span>
                        )}
                        {item.requiresApproval && (
                          <span className="px-2.5 py-1 bg-orange-100 dark:bg-orange-900/30 rounded-md text-xs font-medium text-orange-700 dark:text-orange-400 flex items-center gap-1">
                            <Shield className="w-3 h-3" />
                            Requer aprovação
                          </span>
                        )}
                      </div>
                    )}

                    <button
                      onClick={() => loadItemDetails(item.id)}
                      className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center justify-center gap-2 transition-all font-semibold shadow-sm hover:shadow-md group-hover:scale-[1.02]"
                    >
                      Solicitar Serviço
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {items.length === 0 && (
              <div className="text-center py-20">
                <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600 dark:text-gray-400 mb-4">
                  Nenhum serviço disponível nesta categoria
                </p>
                <button
                  onClick={handleBackToSubcategories}
                  className="text-blue-600 hover:underline"
                >
                  Voltar para subcategorias
                </button>
              </div>
            )}
          </div>
        )}

        {/* Saída Discreta de Pedido Genérico no Rodapé do Catálogo (sem becos sem saída) */}
        {canCreateGenericTicket && (
          <div className="mt-10 bg-white dark:bg-gray-800 border border-dashed border-gray-300 dark:border-gray-600 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                  Não encontrou o que procura no catálogo?
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Abra um pedido genérico e a nossa equipa encaminha-o para a área responsável.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openGenericTicketModal(searchTerm.trim())}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-primary-600 text-primary-700 dark:text-primary-300 hover:bg-primary-50 dark:hover:bg-primary-900/20 text-sm font-medium transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              Abrir Pedido Genérico
            </button>
          </div>
        )}
      </div>

      {/* Modal de Solicitação */}
      <Modal isOpen={showRequestModal && Boolean(selectedItem)} onClose={closeRequestModal}>
        {selectedItem && (
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-blue-600 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-lg">
                  {renderIcon(selectedItem.icon, "w-6 h-6 text-white")}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">{selectedItem.name}</h2>
                  {selectedItem.shortDescription && (
                    <p className="text-sm text-blue-100 mt-0.5">
                      {selectedItem.shortDescription}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={closeRequestModal}
                className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-white" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <form id="service-request-form" onSubmit={handleSubmitRequest} className="p-6 space-y-6">
                {selectedItem.fullDescription && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                      <AlertCircle className="w-5 h-5" />
                      <h3 className="font-semibold">Sobre este serviço</h3>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed pl-7">
                      {selectedItem.fullDescription}
                    </p>
                  </div>
                )}

                {(formatDeliveryTime(selectedItem.estimatedDeliveryTime) || formatEstimatedCost(selectedItem.estimatedCost, selectedItem.costCurrency) || selectedItem.sla?.resolutionTimeMinutes) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pl-7">
                    {formatDeliveryTime(selectedItem.estimatedDeliveryTime) && (
                      <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                          <Clock className="w-4 h-4" />
                          <span className="text-xs font-medium">Prazo de Entrega</span>
                        </div>
                        <div className="text-base font-bold text-gray-900 dark:text-white">
                          {formatDeliveryTime(selectedItem.estimatedDeliveryTime)}
                        </div>
                      </div>
                    )}

                    {selectedItem.sla?.resolutionTimeMinutes && (
                      <div className="p-3 bg-sky-50 dark:bg-sky-900/20 rounded-lg border border-sky-200 dark:border-sky-800">
                        <div className="flex items-center gap-2 text-sky-700 dark:text-sky-300 mb-1">
                          <Zap className="w-4 h-4" />
                          <span className="text-xs font-medium">SLA Previsto</span>
                        </div>
                        <div className="text-base font-bold text-sky-900 dark:text-sky-100">
                          {formatSlaDuration(selectedItem.sla.resolutionTimeMinutes)}
                        </div>
                      </div>
                    )}

                    {formatEstimatedCost(selectedItem.estimatedCost, selectedItem.costCurrency) && (
                      <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                          <CreditCard className="w-4 h-4" />
                          <span className="text-xs font-medium">Custo Estimado</span>
                        </div>
                        <div className="text-base font-bold text-gray-900 dark:text-white">
                          {formatEstimatedCost(selectedItem.estimatedCost, selectedItem.costCurrency)}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-4">
                  {/* Deflexão Inteligente de Base de Conhecimento (Onda 10) */}
                  <KbDeflectionBanner
                    query={`${selectedItem.name || ''} ${additionalDetails || ''}`}
                    onResolved={closeRequestModal}
                  />
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 mb-3">
                    <Settings className="w-5 h-5" />
                    <h3 className="font-semibold">
                      Informações da Solicitação
                    </h3>
                  </div>

                  {selectedItem.customFields && selectedItem.customFields.length > 0 ? (
                    <div className="space-y-4 pl-7">
                      {selectedItem.customFields.map((field) => renderFormField(field))}
                    </div>
                  ) : (
                    <div className="ml-7 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg text-center">
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        ✓ Este serviço não requer informações adicionais
                      </p>
                    </div>
                  )}
                </div>

                {/* Detalhes Adicionais */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                    <FileText className="w-5 h-5" />
                    <h3 className="font-semibold">Detalhes Adicionais</h3>
                  </div>
                  <div className="pl-7">
                    <RichTextEditor
                      value={additionalDetails}
                      onChange={setAdditionalDetails}
                      placeholder="Descreva detalhadamente a sua necessidade, problemas encontrados, ou qualquer informação adicional relevante..."
                      className="min-h-[200px]"
                    />

                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                      Quanto mais detalhes fornecer, melhor poderemos atendê-lo
                    </p>
                  </div>
                </div>

                {/* Upload de Ficheiros (Drag-and-Drop real + Multipart) */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                    <Paperclip className="w-5 h-5" />
                    <h3 className="font-semibold">Anexos</h3>
                  </div>
                  <div className="pl-7 space-y-3">
                    <label
                      onDragOver={handleDragOverFiles}
                      onDragLeave={handleDragLeaveFiles}
                      onDrop={handleDropFiles}
                      className={`flex items-center justify-center gap-2 w-full p-4 border-2 border-dashed rounded-lg transition-colors cursor-pointer ${
                        isDraggingFiles
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                          : 'border-gray-300 dark:border-gray-600 hover:border-blue-500 dark:hover:border-blue-500'
                      }`}
                    >
                      <Upload className="w-5 h-5 text-gray-400" />
                      <span className="text-sm text-gray-600 dark:text-gray-400">
                        {isDraggingFiles
                          ? 'Solte os ficheiros aqui para anexar'
                          : 'Clique para selecionar ficheiros ou arraste aqui'}
                      </span>
                      <input
                        type="file"
                        multiple
                        onChange={handleFileUpload}
                        className="hidden"
                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"
                      />
                    </label>

                    {attachments.length > 0 && (
                      <div className="space-y-2">
                        {attachments.map((file, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700 rounded-lg">
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <Paperclip className="w-4 h-4 text-gray-400 flex-shrink-0" />
                              <span className="text-sm text-gray-700 dark:text-gray-300 truncate">
                                {file.name}
                              </span>
                              <span className="text-xs text-gray-500">
                                ({(file.size / 1024).toFixed(1)} KB)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeAttachment(index)}
                              className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                            >
                              <X className="w-4 h-4 text-gray-500" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Máximo 20MB por ficheiro (envio seguro multipart). Formatos aceites: imagens, PDF, Word, Excel, texto, ZIP
                    </p>
                  </div>
                </div>

                {/* Bloco Recolhível: Opções Adicionais (Urgência, Prazo e Notificar Pessoas) */}
                <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowOptionalFields((prev) => !prev)}
                    className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 dark:bg-gray-700/50 hover:bg-gray-100 dark:hover:bg-gray-700 text-sm font-medium text-gray-800 dark:text-gray-200 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Settings className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      Opções adicionais (Urgência, Prazo Esperado e Observadores)
                      {(userPriority || expectedResolutionTime || watchers.length > 0) && (
                        <span className="px-2 py-0.5 text-xs rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
                          Configurado
                        </span>
                      )}
                    </span>
                    {showOptionalFields ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                  {showOptionalFields && (
                    <div className="p-4 space-y-5 bg-white dark:bg-gray-800">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          Urgência da Solicitação
                        </label>
                        <select
                          value={userPriority}
                          onChange={(e) => setUserPriority(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                        >
                          <option value="">Usar prioridade padrão do serviço</option>
                          <option value="baixa">🟢 Baixa - Pode aguardar alguns dias</option>
                          <option value="media">🟡 Média - Necessário em breve</option>
                          <option value="alta">🟠 Alta - Necessário urgentemente</option>
                          <option value="critica">🔴 Crítica - Bloqueando trabalho</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          Prazo Esperado
                        </label>
                        <input
                          type="date"
                          value={expectedResolutionTime}
                          onChange={(e) => setExpectedResolutionTime(e.target.value)}
                          min={new Date().toISOString().split('T')[0]}
                          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                        />
                      </div>

                      <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-900/10 border border-blue-200/70 dark:border-blue-800/50 space-y-2">
                        <label className="text-sm font-semibold text-blue-800 dark:text-blue-200 flex items-center gap-2">
                          <Mail className="w-4 h-4" />
                          Notificar Outras Pessoas (Observadores)
                        </label>
                        <p className="text-xs text-blue-600 dark:text-blue-300">
                          Adicione emails de colegas que devem acompanhar este ticket.
                        </p>
                        <WatchersField
                          watchers={watchers}
                          onChange={setWatchers}
                          placeholder="Digite emails de pessoas que devem ser notificadas..."
                        />
                      </div>
                    </div>
                  )}
                </div>

              </form>
            </div>

            <div className="border-t border-gray-200 dark:border-gray-700 p-6 bg-gray-50 dark:bg-gray-800">
              {selectedItem.requiresApproval && (
                <div className="mb-4 p-3 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-lg">
                  <p className="text-sm text-orange-700 dark:text-orange-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    Esta solicitação será enviada para aprovação antes de ser processada
                  </p>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={closeRequestModal}
                  className="flex-1 py-2.5 px-4 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-white dark:hover:bg-gray-700 transition-colors font-medium text-gray-700 dark:text-gray-300"
                  disabled={submitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="service-request-form"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-5 h-5" />
                      {selectedItem.requiresApproval ? 'Enviar para Aprovação' : 'Solicitar Agora'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de Pedido Genérico fora do Catálogo */}
      <Modal
        isOpen={showGenericModal}
        onClose={closeGenericTicketModal}
        ariaLabel="Abrir Pedido Genérico"
      >
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-primary-600 to-primary-700 px-6 py-4 flex items-center justify-between text-white">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <MessageSquare className="w-5 h-5" />
                Abrir Pedido Genérico
              </h2>
              <p className="text-xs text-primary-100 mt-0.5">
                Descreva a sua necessidade e a nossa equipa encaminha para a área certa
              </p>
            </div>
            <button
              type="button"
              onClick={closeGenericTicketModal}
              className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            <form id="generic-ticket-form" onSubmit={handleSubmitGenericTicket} className="space-y-5">
              <KbDeflectionBanner
                query={`${genericForm.subject} ${genericForm.description.replace(/<[^>]*>/g, '')}`}
                onResolved={closeGenericTicketModal}
              />

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Assunto *
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  maxLength={255}
                  value={genericForm.subject}
                  onChange={(e) => setGenericForm((prev) => ({ ...prev, subject: e.target.value }))}
                  placeholder="Ex: Dúvida sobre faturamento ou pedido fora do catálogo..."
                  className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Tipo de Pedido
                  </label>
                  <select
                    value={genericForm.type}
                    onChange={(e) => setGenericForm((prev) => ({ ...prev, type: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="suporte">Suporte / Dúvida</option>
                    <option value="incidente">Incidente / Problema</option>
                    <option value="requisicao">Requisição de Serviço</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Urgência
                  </label>
                  <select
                    value={genericForm.priority}
                    onChange={(e) => setGenericForm((prev) => ({ ...prev, priority: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="baixa">🟢 Baixa</option>
                    <option value="media">🟡 Média</option>
                    <option value="alta">🟠 Alta</option>
                    <option value="critica">🔴 Crítica</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Descrição detalhada *
                </label>
                <RichTextEditor
                  value={genericForm.description}
                  onChange={(val) => setGenericForm((prev) => ({ ...prev, description: val }))}
                  placeholder="Explique o que necessita, passos para reproduzir ou informações úteis..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Anexos (opcional)
                </label>
                <label className="flex items-center justify-center gap-2 w-full p-3.5 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg hover:border-primary-500 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-gray-400" />
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    Adicionar ficheiros (máx. 20MB cada)
                  </span>
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      appendSelectedFiles(e.target.files, setGenericAttachments);
                      e.target.value = '';
                    }}
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"
                  />
                </label>
                {genericAttachments.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {genericAttachments.map((file, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3 py-1.5 bg-gray-50 dark:bg-gray-700 rounded-lg text-sm">
                        <span className="truncate">{file.name}</span>
                        <button
                          type="button"
                          onClick={() => setGenericAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-gray-400 hover:text-red-500"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Observadores (opcional)
                </label>
                <WatchersField
                  watchers={genericWatchers}
                  onChange={setGenericWatchers}
                  placeholder="Emails de colegas a notificar..."
                />
              </div>
            </form>
          </div>

          <div className="border-t border-gray-200 dark:border-gray-700 px-6 py-4 bg-gray-50 dark:bg-gray-800 flex gap-3">
            <button
              type="button"
              onClick={closeGenericTicketModal}
              disabled={genericSubmitting}
              className="flex-1 py-2.5 px-4 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-white dark:hover:bg-gray-700 font-medium text-gray-700 dark:text-gray-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="generic-ticket-form"
              disabled={genericSubmitting}
              className="flex-1 py-2.5 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {genericSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
              {genericSubmitting ? 'A abrir pedido...' : 'Abrir Pedido'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default ServiceCatalogHierarchical;
