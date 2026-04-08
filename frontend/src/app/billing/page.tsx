'use client'
import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { billingApi } from '@/lib/api'
import { CheckCircle, XCircle, Zap, Shield, Building2, Loader2 } from 'lucide-react'

// ── Plan definitions ──────────────────────────────────────────────────────────
const PLANS = [
  {
    id: 'starter',
    nameAr: 'المبتدئ',
    nameEn: 'Starter',
    priceUSD: 299,
    period: '/شهر',
    features: [
      'إنشاء الملاحظات السريرية (SOAP)',
      'تحليل نتائج المختبر',
      'وصول API كامل',
      'دعم فني عبر البريد',
      'حتى 5 مستخدمين',
    ],
    color: 'blue',
    icon: Zap,
  },
  {
    id: 'pro',
    nameAr: 'الاحترافي',
    nameEn: 'Pro',
    priceUSD: 799,
    period: '/شهر',
    features: [
      'كل مزايا المبتدئ',
      'تقارير التسليم (SBAR)',
      'مساعد صوتي',
      'تحليل دفعي للمختبر',
      'حتى 25 مستخدماً',
      'دعم ذو أولوية',
    ],
    color: 'purple',
    icon: Shield,
    popular: true,
  },
  {
    id: 'enterprise',
    nameAr: 'المؤسسي',
    nameEn: 'Enterprise',
    priceUSD: 0,
    period: 'تواصل معنا',
    features: [
      'كل مزايا الاحترافي',
      'تكامل مع نظام المستشفى (HIS)',
      'تدريب مخصص للفريق',
      'SLA مضمون 99.9%',
      'مستخدمون غير محدودين',
      'دعم مدير حساب مخصص',
    ],
    color: 'emerald',
    icon: Building2,
  },
]

// ── Status badge ──────────────────────────────────────────────────────────────
const STATUS_LABELS: Record<string, { ar: string; color: string }> = {
  trialing:  { ar: 'تجريبي',      color: 'bg-blue-100 text-blue-800' },
  active:    { ar: 'نشط',         color: 'bg-green-100 text-green-800' },
  past_due:  { ar: 'متأخر الدفع', color: 'bg-red-100 text-red-800' },
  canceled:  { ar: 'ملغى',        color: 'bg-gray-100 text-gray-600' },
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function BillingPage() {
  const { user, loading: authLoading } = useAuth()
  const router       = useRouter()
  const searchParams = useSearchParams()

  const [subscription, setSubscription] = useState<any>(null)
  const [loadingSub,   setLoadingSub]   = useState(true)
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null)
  const [portalLoading, setPortalLoading] = useState(false)

  const success  = searchParams.get('success')  === '1'
  const canceled = searchParams.get('canceled') === '1'

  // Redirect unauthenticated users
  useEffect(() => {
    if (!authLoading && !user) router.push('/login')
  }, [user, authLoading, router])

  // Load subscription
  useEffect(() => {
    if (!user?.tenant_id) { setLoadingSub(false); return }
    billingApi.getSubscription(user.tenant_id)
      .then(({ data }) => { if (data) setSubscription(data) })
      .finally(() => setLoadingSub(false))
  }, [user])

  const handleCheckout = async (planId: string) => {
    if (!user?.tenant_id) return
    setCheckoutPlan(planId)
    try {
      const { data, error } = await billingApi.createCheckout({
        plan: planId,
        tenant_id: user.tenant_id,
      })
      if (error) { alert(`خطأ: ${error}`); return }
      if (data?.checkout_url) window.location.href = data.checkout_url
    } finally {
      setCheckoutPlan(null)
    }
  }

  const handlePortal = async () => {
    if (!user?.tenant_id) return
    setPortalLoading(true)
    try {
      const { data, error } = await billingApi.openPortal(user.tenant_id)
      if (error) { alert(`خطأ: ${error}`); return }
      if (data?.portal_url) window.location.href = data.portal_url
    } finally {
      setPortalLoading(false)
    }
  }

  if (authLoading || loadingSub) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    )
  }

  const currentPlan     = subscription?.plan || 'starter'
  const subStatus       = subscription?.subscription_status || 'trialing'
  const statusLabel     = STATUS_LABELS[subStatus] || STATUS_LABELS['trialing']
  const periodEnd       = subscription?.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString('ar-SA')
    : null

  return (
    <div className="min-h-screen bg-gray-50" dir="rtl">
      <div className="max-w-6xl mx-auto px-4 py-12">

        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold text-gray-900">الاشتراكات والفوترة</h1>
          <p className="text-gray-500 mt-2">اختر الخطة المناسبة لمؤسستك الصحية</p>
        </div>

        {/* Success / cancel banners */}
        {success && (
          <div className="flex items-center gap-3 bg-green-50 border border-green-200 text-green-800 p-4 rounded-xl mb-8">
            <CheckCircle className="w-5 h-5 shrink-0" />
            <p>تم الاشتراك بنجاح! سيتم تفعيل خطتك خلال لحظات.</p>
          </div>
        )}
        {canceled && (
          <div className="flex items-center gap-3 bg-yellow-50 border border-yellow-200 text-yellow-800 p-4 rounded-xl mb-8">
            <XCircle className="w-5 h-5 shrink-0" />
            <p>تم إلغاء عملية الدفع. يمكنك المحاولة مجدداً في أي وقت.</p>
          </div>
        )}

        {/* Current subscription card */}
        {subscription && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 mb-10 flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500 mb-1">خطتك الحالية</p>
              <div className="flex items-center gap-3">
                <span className="text-xl font-bold text-gray-900">
                  {PLANS.find(p => p.id === currentPlan)?.nameAr || currentPlan}
                </span>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${statusLabel.color}`}>
                  {statusLabel.ar}
                </span>
              </div>
              {periodEnd && (
                <p className="text-sm text-gray-400 mt-1">تجديد في {periodEnd}</p>
              )}
            </div>
            <button
              onClick={handlePortal}
              disabled={portalLoading || !subscription?.stripe_subscription_id}
              className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors"
            >
              {portalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              إدارة الاشتراك
            </button>
          </div>
        )}

        {/* Plan cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PLANS.map((plan) => {
            const Icon        = plan.icon
            const isCurrentPlan = plan.id === currentPlan
            const isLoading     = checkoutPlan === plan.id

            const colorMap: Record<string, string> = {
              blue:    'border-blue-500 ring-blue-100',
              purple:  'border-purple-500 ring-purple-100',
              emerald: 'border-emerald-500 ring-emerald-100',
            }
            const btnMap: Record<string, string> = {
              blue:    'bg-blue-600 hover:bg-blue-700',
              purple:  'bg-purple-600 hover:bg-purple-700',
              emerald: 'bg-emerald-600 hover:bg-emerald-700',
            }

            return (
              <div
                key={plan.id}
                className={`relative bg-white rounded-2xl border-2 p-6 shadow-sm transition-all ${
                  isCurrentPlan
                    ? `${colorMap[plan.color]} ring-4`
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-purple-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                      الأكثر شيوعاً
                    </span>
                  </div>
                )}
                {isCurrentPlan && (
                  <div className="absolute -top-3 right-4">
                    <span className="bg-green-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                      خطتك الحالية
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-3 mb-4">
                  <div className={`w-10 h-10 rounded-xl bg-${plan.color}-100 flex items-center justify-center`}>
                    <Icon className={`w-5 h-5 text-${plan.color}-600`} />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">{plan.nameAr}</h3>
                    <p className="text-xs text-gray-400">{plan.nameEn}</p>
                  </div>
                </div>

                <div className="mb-6">
                  {plan.priceUSD > 0 ? (
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-gray-900">${plan.priceUSD}</span>
                      <span className="text-gray-400 text-sm">{plan.period}</span>
                    </div>
                  ) : (
                    <p className="text-gray-500 text-sm font-medium">{plan.period}</p>
                  )}
                  <p className="text-xs text-gray-400 mt-1">تجربة مجانية 14 يوماً</p>
                </div>

                <ul className="space-y-2 mb-6">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                      <CheckCircle className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                      {f}
                    </li>
                  ))}
                </ul>

                {plan.id === 'enterprise' ? (
                  <a
                    href="mailto:sales@clinicalmind.ai"
                    className={`block text-center ${btnMap[plan.color]} text-white py-2.5 rounded-lg font-medium text-sm transition-colors`}
                  >
                    تواصل مع المبيعات
                  </a>
                ) : isCurrentPlan ? (
                  <button
                    disabled
                    className="w-full bg-gray-100 text-gray-400 py-2.5 rounded-lg font-medium text-sm cursor-not-allowed"
                  >
                    خطتك الحالية
                  </button>
                ) : (
                  <button
                    onClick={() => handleCheckout(plan.id)}
                    disabled={!!checkoutPlan}
                    className={`w-full ${btnMap[plan.color]} text-white py-2.5 rounded-lg font-medium text-sm disabled:opacity-50 transition-colors flex items-center justify-center gap-2`}
                  >
                    {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    {isLoading ? 'جارٍ التحويل...' : 'ابدأ الآن'}
                  </button>
                )}
              </div>
            )
          })}
        </div>

        {/* Footer note */}
        <p className="text-center text-xs text-gray-400 mt-10">
          جميع الأسعار بالدولار الأمريكي · الفوترة شهرية · يمكن الإلغاء في أي وقت
        </p>
      </div>
    </div>
  )
}
