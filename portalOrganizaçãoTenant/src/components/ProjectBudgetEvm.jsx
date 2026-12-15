import { useEffect, useState } from 'react'
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Plus,
  Trash2,
  Save,
  Clock,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react'
import toast from 'react-hot-toast'
import { confirmDelete } from '../utils/alerts'
import {
  getProjectBudget,
  updateProjectBudget,
  createProjectExpense,
  deleteProjectExpense,
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES
} from '../services/projectService'

const formatMoney = (value, currency = 'AOA') => {
  const num = Number(value) || 0
  return `${num.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`
}

const ProjectBudgetEvm = ({ projectId }) => {
  const [loading, setLoading] = useState(true)
  const [evm, setEvm] = useState(null)
  const [expenses, setExpenses] = useState([])
  const [budgetForm, setBudgetForm] = useState({
    budgetPlanned: 0,
    budgetCurrency: 'AOA',
    hourlyRate: 0
  })
  const [savingBudget, setSavingBudget] = useState(false)

  const [expenseForm, setExpenseForm] = useState({
    category: 'software',
    description: '',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    status: 'paid'
  })
  const [addingExpense, setAddingExpense] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await getProjectBudget(projectId)
      setEvm(res.evm)
      setExpenses(res.expenses || [])
      if (res.budget) {
        setBudgetForm({
          budgetPlanned: res.budget.budgetPlanned ?? 0,
          budgetCurrency: res.budget.budgetCurrency || 'AOA',
          hourlyRate: res.budget.hourlyRate ?? 0
        })
      }
    } catch (error) {
      console.error('Erro ao carregar orçamento/EVM:', error)
      toast.error('Erro ao carregar dados financeiros do projeto')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [projectId])

  const handleSaveBudget = async (e) => {
    e.preventDefault()
    setSavingBudget(true)
    try {
      await updateProjectBudget(projectId, {
        budgetPlanned: Number(budgetForm.budgetPlanned) || 0,
        budgetCurrency: budgetForm.budgetCurrency || 'AOA',
        hourlyRate: Number(budgetForm.hourlyRate) || 0
      })
      toast.success('Configuração de orçamento atualizada')
      loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao atualizar orçamento')
    } finally {
      setSavingBudget(false)
    }
  }

  const handleAddExpense = async (e) => {
    e.preventDefault()
    if (!expenseForm.description.trim() || Number(expenseForm.amount) < 0) {
      toast.error('Informe a descrição e o valor da despesa')
      return
    }
    setAddingExpense(true)
    try {
      await createProjectExpense(projectId, {
        ...expenseForm,
        amount: Number(expenseForm.amount) || 0
      })
      toast.success('Despesa registada')
      setExpenseForm({
        category: 'software',
        description: '',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        status: 'paid'
      })
      loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao registar despesa')
    } finally {
      setAddingExpense(false)
    }
  }

  const handleDeleteExpense = async (expenseId) => {
    const confirmed = await confirmDelete('Remover despesa?', 'Esta ação não pode ser revertida.')
    if (!confirmed) return
    try {
      await deleteProjectExpense(projectId, expenseId)
      toast.success('Despesa removida')
      loadData()
    } catch (error) {
      toast.error('Erro ao remover despesa')
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
      </div>
    )
  }

  const cur = evm?.currency || budgetForm.budgetCurrency || 'AOA'
  const healthBadge = evm?.health === 'critical'
    ? { label: 'Crítico (Desvio Elevado)', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300', icon: AlertTriangle }
    : evm?.health === 'warning'
      ? { label: 'Atenção (Monitorizar Desvio)', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300', icon: AlertTriangle }
      : { label: 'Saudável (Dentro do Previsto)', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300', icon: CheckCircle2 }
  const HealthIcon = healthBadge.icon

  return (
    <div className="space-y-6">
      {/* Banner de Saúde Financeira / EVM */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" />
              Orçamento & Earned Value Management (EVM)
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Combina horas reais das tarefas + cronómetro dos tickets associados + despesas diretas.
            </p>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${healthBadge.cls}`}>
            <HealthIcon className="w-4 h-4" />
            {healthBadge.label}
          </span>
        </div>

        {/* Cards EVM */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">BAC (Orçamento)</p>
            <p className="text-base font-bold mt-1">{formatMoney(evm?.bac, cur)}</p>
          </div>
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20">
            <p className="text-xs text-blue-700 dark:text-blue-300">EV (Valor Agregado)</p>
            <p className="text-base font-bold text-blue-700 dark:text-blue-300 mt-1">{formatMoney(evm?.ev, cur)}</p>
          </div>
          <div className="p-3 rounded-lg bg-purple-50 dark:bg-purple-900/20">
            <p className="text-xs text-purple-700 dark:text-purple-300">AC (Custo Real)</p>
            <p className="text-base font-bold text-purple-700 dark:text-purple-300 mt-1">{formatMoney(evm?.ac, cur)}</p>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">SPI (Prazo)</p>
            <p className={`text-lg font-bold mt-1 flex items-center gap-1 ${
              (evm?.spi || 1) >= 0.95 ? 'text-emerald-600' : (evm?.spi || 1) >= 0.8 ? 'text-amber-600' : 'text-red-600'
            }`}>
              {(evm?.spi || 1) >= 1 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              {Number(evm?.spi ?? 1).toFixed(2)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">CPI (Custo)</p>
            <p className={`text-lg font-bold mt-1 flex items-center gap-1 ${
              (evm?.cpi || 1) >= 0.95 ? 'text-emerald-600' : (evm?.cpi || 1) >= 0.8 ? 'text-amber-600' : 'text-red-600'
            }`}>
              {(evm?.cpi || 1) >= 1 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              {Number(evm?.cpi ?? 1).toFixed(2)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">EAC (Projeção Final)</p>
            <p className="text-base font-bold mt-1">{formatMoney(evm?.eac, cur)}</p>
          </div>
        </div>

        {/* Barra de Consumo & Resumo de Horas */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-gray-600 dark:text-gray-400">Consumo do Orçamento (AC / BAC)</span>
              <span className="font-semibold">{evm?.burnRatePercent || 0}%</span>
            </div>
            <div className="w-full h-2.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
              <div
                className={`h-2.5 rounded-full ${
                  (evm?.burnRatePercent || 0) > 100 ? 'bg-red-500' : (evm?.burnRatePercent || 0) > 85 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(evm?.burnRatePercent || 0, 100)}%` }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 dark:text-gray-300">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-4 h-4 text-primary-500" />
              <strong>Horas Tarefas:</strong> {evm?.hours?.taskActual || 0}h
            </span>
            <span><strong>Horas Tickets:</strong> {evm?.hours?.ticketTracked || 0}h</span>
            <span><strong>Mão de Obra:</strong> {formatMoney(evm?.costs?.labor, cur)}</span>
            <span><strong>Despesas:</strong> {formatMoney(evm?.costs?.totalExpenses, cur)}</span>
          </div>
        </div>
      </div>

      {/* Configuração de Orçamento */}
      <form
        onSubmit={handleSaveBudget}
        className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5"
      >
        <h3 className="text-base font-semibold mb-3">Parâmetros Financeiros do Projeto</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Orçamento Previsto (BAC)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={budgetForm.budgetPlanned}
              onChange={(e) => setBudgetForm({ ...budgetForm, budgetPlanned: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Custo Médio / Hora</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={budgetForm.hourlyRate}
              onChange={(e) => setBudgetForm({ ...budgetForm, hourlyRate: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Moeda</label>
            <select
              value={budgetForm.budgetCurrency}
              onChange={(e) => setBudgetForm({ ...budgetForm, budgetCurrency: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
            >
              <option value="AOA">AOA (Kwanza)</option>
              <option value="USD">USD (Dólar)</option>
              <option value="EUR">EUR (Euro)</option>
              <option value="BRL">BRL (Real)</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={savingBudget}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingBudget ? 'A guardar...' : 'Guardar Orçamento'}
          </button>
        </div>
      </form>

      {/* Registo de Despesas */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-4">
        <h3 className="text-base font-semibold">Despesas & Custos Diretos</h3>

        <form onSubmit={handleAddExpense} className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <select
            value={expenseForm.category}
            onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Descrição da despesa"
            value={expenseForm.description}
            onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
            className="md:col-span-2 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
          />
          <input
            type="number"
            required
            min={0}
            step="0.01"
            placeholder={`Valor (${cur})`}
            value={expenseForm.amount}
            onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
          />
          <select
            value={expenseForm.status}
            onChange={(e) => setExpenseForm({ ...expenseForm, status: e.target.value })}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
          >
            {EXPENSE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <button
            type="submit"
            disabled={addingExpense}
            className="flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> Adicionar
          </button>
        </form>

        {expenses.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-6">
            Nenhuma despesa direta registada neste projeto.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-700/50 text-left text-xs uppercase text-gray-500 dark:text-gray-400">
                <tr>
                  <th className="px-3 py-2">Data</th>
                  <th className="px-3 py-2">Categoria</th>
                  <th className="px-3 py-2">Descrição</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Valor</th>
                  <th className="px-3 py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {expenses.map((exp) => (
                  <tr key={exp.id}>
                    <td className="px-3 py-2 text-gray-500">{exp.expenseDate ? String(exp.expenseDate).slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{EXPENSE_CATEGORIES.find((c) => c.value === exp.category)?.label || exp.category}</td>
                    <td className="px-3 py-2 font-medium">{exp.description}</td>
                    <td className="px-3 py-2">
                      <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100 dark:bg-gray-700">
                        {EXPENSE_STATUSES.find((s) => s.value === exp.status)?.label || exp.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">{formatMoney(exp.amount, cur)}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                        title="Remover"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default ProjectBudgetEvm
