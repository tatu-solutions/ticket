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
import api from '../services/api';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import WatchersField from '../components/WatchersField';
import RichTextEditor from '../components/RichTextEditor';

const ServiceCatalogHierarchical = () => {
  const navigate = useNavigate();
  // Estados de navegação
  const [navigationLevel, setNavigationLevel] = useState('categories'); // 'categories', 'subcategories', 'items'
  const [rootCategories, setRootCategories] = useState([]);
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
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [userPriority, setUserPriority] = useState('');
  const [expectedResolutionTime, setExpectedResolutionTime] = useState('');
  const [watchers, setWatchers] = useState([]); // Emails para notificar

  useEffect(() => {
    loadRootCategories();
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
    setAdditionalDetails('');
    setUserPriority('');
    setExpectedResolutionTime('');
    setWatchers([]);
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

  // ===== UPLOAD DE FICHEIROS =====

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files);
    const maxSize = 10 * 1024 * 1024; // 10MB

    for (const file of files) {
      if (file.size > maxSize) {
        toast.error(`Ficheiro ${file.name} excede o tamanho máximo de 10MB`);
        continue;
      }

      // Converter para base64
      const reader = new FileReader();
      reader.onload = (event) => {
        setAttachments(prev => [...prev, {
          name: file.name,
          size: file.size,
          type: file.type,
          data: event.target.result
        }]);
      };
      reader.readAsDataURL(file);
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
      const payload = {
        catalogItemId: selectedItem.id,
        formData,
        additionalDetails,
        userPriority,
        expectedResolutionTime,
        attachments: attachments.map(f => ({
          name: f.name,
          size: f.size,
          type: f.type,
          data: f.data
        })),
        clientWatchers: watchers // Incluir emails de observadores
      };

      const response = await api.post(
        `/catalog/requests`,
        payload
      );

      if (response.data.requiresApproval) {
        toast.success('✅ Solicitação enviada para aprovação!', { duration: 3000, icon: '📋' });
        setTimeout(() => navigate('/my-requests'), 1500);
      } else if (response.data.ticket && response.data.ticket.id) {
        toast.success('🎉 Ticket criado automaticamente!', { duration: 3000 });
        setTimeout(() => navigate(`/tickets/${response.data.ticket.id}`), 1500);
      } else {
        toast.success('✅ Solicitação enviada!', { duration: 3000 });
        setTimeout(() => navigate('/my-requests'), 1500);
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
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`Ficheiro ${file.name} excede o limite de 10MB`);
        return;
      }
      handleChange(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        setAttachments(prev => [
          ...prev,
          {
            name: file.name,
            size: file.size,
            type: file.type,
            data: event.target.result
          }
        ]);
      };
      reader.readAsDataURL(file);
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
              <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                <Search className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                <p className="text-gray-600 dark:text-gray-400">
                  Nenhum serviço encontrado para "{searchTerm.trim()}".
                </p>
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

        {/* NÍVEL 1: Categorias Raiz */}
        {searchTerm.trim().length < 2 && !loading && navigationLevel === 'categories' && (
          <div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {rootCategories.map((category) => (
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
                  {/* Background com gradiente ou imagem */}
                  <div 
                    className={`relative ${category.imageUrl
                      ? 'bg-gray-900'
                      : `bg-gradient-to-br ${getCategoryColor(category.color)}`
                    } p-6 text-white flex flex-col`}
                    style={{ 
                      height: '320px', 
                      borderRadius: '16px'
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
              ))}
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
                    {(formatEstimatedCost(item.estimatedCost, item.costCurrency) || formatDeliveryTime(item.estimatedDeliveryTime) || item.requiresApproval) && (
                      <div className="flex gap-2 mb-4 flex-wrap">
                        {formatDeliveryTime(item.estimatedDeliveryTime) && (
                          <span className="px-2.5 py-1 bg-gray-100 dark:bg-gray-700 rounded-md text-xs font-medium text-gray-700 dark:text-gray-300 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDeliveryTime(item.estimatedDeliveryTime)}
                          </span>
                        )}
                        {formatEstimatedCost(item.estimatedCost, item.costCurrency) && (
                          <span className="px-2.5 py-1 bg-green-100 dark:bg-green-900/30 rounded-md text-xs font-medium text-green-700 dark:text-green-400 flex items-center gap-1">
                            <Euro className="w-3 h-3" />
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

                {(formatDeliveryTime(selectedItem.estimatedDeliveryTime) || formatEstimatedCost(selectedItem.estimatedCost, selectedItem.costCurrency)) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-7">
                    {formatDeliveryTime(selectedItem.estimatedDeliveryTime) && (
                      <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                          <Clock className="w-4 h-4" />
                          <span className="text-xs font-medium">Prazo de Entrega</span>
                        </div>
                        <div className="text-lg font-bold text-gray-900 dark:text-white">
                          {formatDeliveryTime(selectedItem.estimatedDeliveryTime)}
                        </div>
                      </div>
                    )}

                    {formatEstimatedCost(selectedItem.estimatedCost, selectedItem.costCurrency) && (
                      <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                          <Euro className="w-4 h-4" />
                          <span className="text-xs font-medium">Custo Estimado</span>
                        </div>
                        <div className="text-lg font-bold text-gray-900 dark:text-white">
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

                {/* Upload de Ficheiros */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                    <Paperclip className="w-5 h-5" />
                    <h3 className="font-semibold">Anexos</h3>
                  </div>
                  <div className="pl-7 space-y-3">
                    <label className="flex items-center justify-center gap-2 w-full p-4 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer">
                      <Upload className="w-5 h-5 text-gray-400" />
                      <span className="text-sm text-gray-600 dark:text-gray-400">
                        Clique para selecionar ficheiros ou arraste aqui
                      </span>
                      <input
                        type="file"
                        multiple
                        onChange={handleFileUpload}
                        className="hidden"
                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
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
                      Máximo 10MB por ficheiro. Formatos aceites: imagens, PDF, Word, Excel, texto
                    </p>
                  </div>
                </div>

                {/* Prioridade do Cliente */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                    <AlertTriangle className="w-5 h-5" />
                    <h3 className="font-semibold">Urgência da Solicitação</h3>
                  </div>
                  <div className="pl-7">
                    <select
                      value={userPriority}
                      onChange={(e) => setUserPriority(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                    >
                      <option value="">Selecione a urgência...</option>
                      <option value="baixa">🟢 Baixa - Pode aguardar alguns dias</option>
                      <option value="media">🟡 Média - Necessário em breve</option>
                      <option value="alta">🟠 Alta - Necessário urgentemente</option>
                      <option value="critica">🔴 Crítica - Bloqueando trabalho</option>
                    </select>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Esta informação ajuda-nos a priorizar o atendimento
                    </p>
                  </div>
                </div>

                {/* Prazo Esperado */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                    <Calendar className="w-5 h-5" />
                    <h3 className="font-semibold">Prazo Esperado</h3>
                  </div>
                  <div className="pl-7">
                    <input
                      type="date"
                      value={expectedResolutionTime}
                      onChange={(e) => setExpectedResolutionTime(e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                    />
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Quando necessita que esta solicitação seja resolvida?
                    </p>
                  </div>
                </div>

                {/* Campo de Watchers - NOVO RECURSO */}
                <div className="border-t border-gray-200 dark:border-gray-700 pt-6 mt-6 bg-blue-50 dark:bg-blue-900/10 p-4 rounded-lg">
                  <div className="mb-4">
                    <h3 className="text-lg font-semibold text-blue-800 dark:text-blue-200 flex items-center gap-2">
                      <Mail className="w-5 h-5" />
                      🆕 Notificar Outras Pessoas
                    </h3>
                    <p className="text-sm text-blue-600 dark:text-blue-300">
                      Adicione emails de pessoas que devem receber notificações sobre este ticket
                    </p>
                  </div>
                  <WatchersField
                    watchers={watchers}
                    onChange={setWatchers}
                    placeholder="Digite emails de pessoas que devem ser notificadas..."
                  />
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
    </div>
  );
};

export default ServiceCatalogHierarchical;
