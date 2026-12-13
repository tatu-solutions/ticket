import {
  AlertCircle,
  AppWindow,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Bug,
  Building,
  Building2,
  Calendar,
  CheckCircle,
  ClipboardList,
  Clock,
  Cloud,
  Code,
  Cog,
  Cpu,
  CreditCard,
  Database,
  Download,
  File,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  HardDrive,
  Headphones,
  HelpCircle,
  Home,
  Inbox,
  Info,
  Key,
  Laptop,
  Layers,
  LifeBuoy,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Monitor,
  Network,
  Package,
  Phone,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings,
  Shield,
  ShoppingCart,
  Smartphone,
  Star,
  Tag,
  Terminal,
  Ticket,
  Truck,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';

const ICON_REGISTRY = {
  AlertCircle,
  AppWindow,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Bug,
  Building,
  Building2,
  Calendar,
  CheckCircle,
  ClipboardList,
  Clock,
  Cloud,
  Code,
  Cog,
  Cpu,
  CreditCard,
  Database,
  Download,
  File,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  HardDrive,
  Headphones,
  HelpCircle,
  Home,
  Inbox,
  Info,
  Key,
  Laptop,
  Layers,
  LifeBuoy,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Monitor,
  Network,
  Package,
  Phone,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings,
  Shield,
  ShoppingCart,
  Smartphone,
  Star,
  Tag,
  Terminal,
  Ticket,
  Truck,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wifi,
  Wrench,
  Zap,
};

const ICON_MAPPINGS = {
  backup: 'HardDrive',
  email: 'Mail',
  comunicacao: 'Mail',
  'comunicação': 'Mail',
  hardware: 'Monitor',
  equipamentos: 'Monitor',
  infraestrutura: 'Server',
  servidores: 'Server',
  outros: 'Package',
  acesso: 'Lock',
  autenticacao: 'Shield',
  'autenticação': 'Shield',
  recuperacao: 'RotateCcw',
  'recuperação': 'RotateCcw',
  rede: 'Wifi',
  conectividade: 'Wifi',
  seguranca: 'Shield',
  'segurança': 'Shield',
  software: 'Package',
  aplicacoes: 'AppWindow',
  'aplicações': 'AppWindow',
  telefonia: 'Phone',
  voip: 'Phone',
  tecnologias: 'Monitor',
  informacao: 'Monitor',
  'informação': 'Monitor',
  facilities: 'Building',
  recursos: 'Users',
  humanos: 'Users',
  communication: 'MessageSquare',
  equipment: 'Monitor',
  infrastructure: 'Server',
  servers: 'Server',
  other: 'Package',
  access: 'Key',
  authentication: 'Shield',
  network: 'Wifi',
  security: 'Shield',
  applications: 'AppWindow',
  telephony: 'Phone',
  technology: 'Monitor',
  information: 'Monitor',
  human: 'Users',
  resources: 'Users',
};

const DynamicIcon = ({ icon, className = 'w-6 h-6', style, fallback = 'FolderOpen' }) => {
  if (!icon) {
    const FallbackIcon = ICON_REGISTRY[fallback] || FolderOpen;
    return <FallbackIcon className={className} style={style} />;
  }

  const normalizedName = String(icon)
    .split(/[-_\s]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('');

  const IconComponent =
    ICON_REGISTRY[normalizedName] ||
    ICON_REGISTRY[icon] ||
    ICON_REGISTRY[ICON_MAPPINGS[String(icon).toLowerCase()]] ||
    ICON_REGISTRY[ICON_MAPPINGS[normalizedName.toLowerCase()]];

  if (IconComponent) {
    return <IconComponent className={className} style={style} />;
  }

  const isEmoji = /^[\p{Emoji_Presentation}\p{Extended_Pictographic}]+$/u.test(String(icon));
  if (isEmoji) {
    return (
      <span className={className} style={style}>
        {icon}
      </span>
    );
  }

  const FallbackIcon = ICON_REGISTRY[fallback] || FolderOpen;
  return <FallbackIcon className={className} style={style} />;
};

export default DynamicIcon;
