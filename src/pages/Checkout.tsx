import { track as gaTrack } from '../lib/analytics';
import React, { useState } from 'react';
import { WHATSAPP_ENABLED, whatsappLink } from '../config/site';
import { motion, AnimatePresence } from 'motion/react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, ArrowRight, ArrowLeft, ShieldCheck, CreditCard, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { computeSubscriptionAmount } from '../lib/subscriptionPricing';
import { checkoutPaymentMethods, isCardMethod } from '../lib/checkoutPayment';
import { IzipayCardForm } from '../components/IzipayCardForm';

const PLAN_DETAILS = {
  'emprendedor': {
    name: 'Emprendedor',
    price: 15,
    features: [
      'Hasta 50 productos',
      'Catálogo Digital',
      'Pedidos por WhatsApp',
      'Código QR para compartir'
    ]
  },
  'negocio': {
    name: 'Negocio Pequeño',
    price: 39,
    features: [
      'Hasta 300 productos',
      'Punto de Venta (POS)',
      'Control de Inventario',
      'Gestión de Clientes (CRM)'
    ]
  },
  'empresa': {
    name: 'Empresa',
    price: 79,
    features: [
      'Hasta 700 productos',
      'Todo lo del plan Negocio',
      'Múltiples sucursales',
      'Soporte prioritario'
    ]
  }
};

type CheckoutStep = 'summary' | 'payment-method' | 'payment-details' | 'register' | 'success';
type PaidHow = 'voucher' | 'card' | 'card-wait';

export default function Checkout() {
  const { planId } = useParams<{ planId: string }>();
  
  const selectedPlan = PLAN_DETAILS[(planId as keyof typeof PLAN_DETAILS) || 'negocio'];

  const totalWithIgv = computeSubscriptionAmount(selectedPlan.name, 1) ?? selectedPlan.price;
  const igvAmount = Math.round((totalWithIgv - selectedPlan.price) * 100) / 100;
  
  const [step, setStep] = useState<CheckoutStep>('summary');
  const [cardEnabled, setCardEnabled] = useState(false);
  const [sessionEmail, setSessionEmail] = useState<string | null | undefined>(undefined);
  const [paidHow, setPaidHow] = useState<PaidHow>('voucher');
  const [accountNote, setAccountNote] = useState('');
  const paymentMethods = checkoutPaymentMethods(cardEnabled);
  const [formData, setFormData] = useState({
    businessName: '',
    ownerName: '',
    email: '',
    password: '',
  });
  const [paymentMethod, setPaymentMethod] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  // Datos de pago públicos: el servidor solo los entrega si son reales
  // (si siguen siendo los de ejemplo, responde configured:false y pedimos
  // coordinar el pago por WhatsApp).
  const [paymentSettings, setPaymentSettings] = useState<{ configured: boolean; companyName?: string; accountNumber?: string }>({ configured: false });

  React.useEffect(() => {
    fetch('/api/payment-settings')
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (data) setPaymentSettings(data); })
      .catch(() => null);
    fetch('/api/izipay/config')
      .then(r => (r.ok ? r.json() : null))
      .then(data => setCardEnabled(Boolean(data?.enabled)))
      .catch(() => setCardEnabled(false));
    supabase.auth.getSession()
      .then(({ data }) => setSessionEmail(data.session?.user?.email || null))
      .catch(() => setSessionEmail(null));
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const submitPendingPayment = async (businessName: string, email: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch('/api/subscription-payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          businessName,
          plan: selectedPlan.name,
          amount: totalWithIgv,
          paymentMethod,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || 'No se pudo registrar el pago');
      }
    } catch (err: any) {
      console.error('Error registrando pago pendiente', err);
      alert(err.message || 'Hubo un problema al registrar tu comprobante. Contacta a soporte si el problema persiste.');
    }
  };

  
  const handlePaymentSubmit = async () => {
    setIsLoading(true);
    const { data: { user } } = await supabase.auth.getUser();

    if (user) {
      await submitPendingPayment("Tu Empresa", user.email || "cliente@ejemplo.com");
      setIsLoading(false);
      setStep('success');
    } else {
      setIsLoading(false);
      setStep('register');
    }
  };


  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    
    try {
      const { data, error } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            full_name: formData.ownerName,
            business_name: formData.businessName
          }
        }
      });
      
      if (error) throw error;

      gaTrack('sign_up', { method: 'checkout' });
      gaTrack('renewal_started', { source: 'checkout' });
      await submitPendingPayment(formData.businessName, formData.email || "cliente@ejemplo.com");

      setStep('success');
    } catch (err: any) {
      alert(err.message || 'Error al registrarse');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans selection:bg-indigo-200">
      <header className="bg-white border-b border-slate-200 h-16 flex items-center px-6 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto w-full flex items-center justify-between">
          <Link to="/" className="text-xl font-bold tracking-tight text-slate-800">
            <img src="/logo.png" alt="WowSmart" className="h-8 object-contain" />
          </Link>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            <span className="hidden sm:inline">Pago Seguro</span>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto pt-10 pb-20 px-4">
        {/* Progress Bar */}
        <div className="flex items-center justify-between mb-10 relative">
          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-slate-200 -z-10 rounded-full"></div>
          
          <div className={`absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-indigo-600 -z-10 rounded-full transition-all duration-500`}
            style={{ width: step === 'summary' ? '0%' : step === 'payment-method' ? '33%' : step === 'payment-details' ? '33%' : step === 'register' ? '66%' : '100%' }}
          ></div>

          {[
            { id: 'summary', label: 'Resumen' },
            { id: 'payment-method', label: 'Pago' },
            { id: 'register', label: 'Registro' },
            { id: 'success', label: 'Listo' }
          ].map((s, i) => {
            const isCompleted = 
              (s.id === 'summary' && step !== 'summary') ||
              (s.id === 'payment-method' && (step === 'register' || step === 'success')) ||
              (s.id === 'register' && step === 'success');
              
            const isCurrent = s.id === step || (s.id === 'payment-method' && step === 'payment-details');

            return (
              <div key={s.id} className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold border-2 transition-colors ${
                  isCompleted ? 'bg-indigo-600 border-indigo-600 text-white' : 
                  isCurrent ? 'bg-white border-indigo-600 text-indigo-600' : 'bg-white border-slate-300 text-slate-400'
                }`}>
                  {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : i + 1}
                </div>
                <span className={`text-xs mt-2 font-medium absolute -bottom-6 whitespace-nowrap ${isCurrent || isCompleted ? 'text-slate-800' : 'text-slate-400'}`}>
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-16">
          <AnimatePresence mode="wait">
            
            {/* Step 1: Summary */}
            {step === 'summary' && (
              <motion.div
                key="summary"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden"
              >
                <div className="p-8 border-b border-slate-100 text-center bg-slate-900 text-white">
                  <h2 className="text-2xl font-extrabold tracking-tight mb-2">Plan {selectedPlan.name}</h2>
                  <div className="flex items-end justify-center gap-1 mb-1">
                    <span className="text-5xl font-black">S/ {selectedPlan.price}</span>
                    <span className="text-slate-400 font-medium mb-1">/mes</span>
                  </div>
                  <p className="text-slate-400 text-xs mb-4">+ IGV (18%) = S/ {totalWithIgv.toFixed(2)} /mes</p>
                  <p className="text-slate-300 text-sm">Cobro mensual recurrente. Cancela cuando quieras.</p>
                </div>

                <div className="p-8">
                  <h3 className="font-bold text-slate-800 mb-4 uppercase tracking-wider text-xs">Lo que incluye:</h3>
                  <ul className="space-y-4 mb-8">
                    {selectedPlan.features.map((feature, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-indigo-600 shrink-0" />
                        <span className="text-slate-600 font-medium">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <button 
                    onClick={() => setStep('payment-method')}
                    className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md shadow-indigo-600/20 transition-all flex justify-center items-center gap-2"
                  >
                    Continuar al pago <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* Step 2: Payment Method */}
            {step === 'payment-method' && (
              <motion.div
                key="payment-method"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden p-8">
                  <button 
                    onClick={() => setStep('summary')}
                    className="flex items-center gap-2 text-slate-500 font-bold hover:text-slate-800 transition-colors mb-6 -ml-2"
                  >
                    <ArrowLeft className="w-4 h-4" /> Volver
                  </button>
                  <div className="text-center mb-8">
                    <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-2">¿Cómo deseas pagar?</h2>
                    <p className="text-slate-500 font-medium">Selecciona tu método de pago preferido para activar el plan {selectedPlan.name}.</p>
                  </div>

                  <div className="space-y-3 mb-8">
                    {paymentMethods.map(method => (
                      <label 
                        key={method.id} 
                        className={`flex items-center justify-between p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                          paymentMethod === method.label ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input 
                            type="radio" 
                            name="paymentMethod" 
                            value={method.label} 
                            checked={paymentMethod === method.label}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                            className="w-5 h-5 text-indigo-600 focus:ring-indigo-600 border-slate-300"
                          />
                          <span className="font-bold text-slate-700">{method.label}</span>
                        </div>
                        {method.id === 'tarjeta'
                          ? <CreditCard className="w-5 h-5 text-indigo-600" />
                          : <div className="w-8 h-8 bg-slate-100 rounded flex items-center justify-center text-xs font-bold text-slate-500">QR</div>}
                      </label>
                    ))}
                  </div>

                  {!cardEnabled && (
                    <p className="text-xs text-slate-400 text-center mb-6">
                      Próximamente: pago con tarjeta de crédito/débito vía Izipay.
                    </p>
                  )}

                  <button 
                    onClick={() => setStep('payment-details')}
                    disabled={!paymentMethod}
                    className="w-full py-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-md transition-all flex justify-center items-center gap-2 disabled:opacity-50"
                  >
                    Continuar con el pago
                  </button>
                </div>
              </motion.div>
            )}

            {/* Step 3: Payment Details */}
            {step === 'payment-details' && (
              <motion.div
                key="payment-details"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <button 
                  onClick={() => setStep('payment-method')}
                  className="flex items-center gap-2 text-slate-500 font-bold hover:text-slate-800 transition-colors mb-6"
                >
                  <ArrowLeft className="w-4 h-4" /> Cambiar método
                </button>

                <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="p-8 border-b border-slate-100 text-center bg-slate-50">
                    <span className="inline-block px-3 py-1 bg-indigo-100 text-indigo-700 font-bold text-xs rounded-full mb-4 uppercase tracking-widest">
                      Plan {selectedPlan.name}
                    </span>
                    <div className="max-w-[240px] mx-auto text-sm">
                      <div className="flex justify-between text-slate-500 mb-1">
                        <span>Subtotal</span>
                        <span>S/ {selectedPlan.price.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-500 mb-3">
                        <span>IGV (18%)</span>
                        <span>S/ {igvAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-baseline border-t border-slate-200 pt-3">
                        <span className="text-sm font-bold text-slate-500">Total a pagar</span>
                        <span className="text-3xl font-black text-slate-900">S/ {totalWithIgv.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-8">
                    {isCardMethod(paymentMethod) ? (
                      <div>
                        {sessionEmail === undefined ? (
                          <p className="text-center text-slate-500">Cargando tu cuenta…</p>
                        ) : !sessionEmail ? (
                          <form onSubmit={async (e) => {
                            e.preventDefault();
                            setIsLoading(true);
                            setAccountNote('');
                            try {
                              const { data, error } = await supabase.auth.signUp({
                                email: formData.email,
                                password: formData.password,
                                options: {
                                  data: { full_name: formData.ownerName, business_name: formData.businessName },
                                  emailRedirectTo: window.location.origin + `/checkout/${planId || 'negocio'}`,
                                },
                              });
                              if (error) throw error;
                              gaTrack('sign_up', { method: 'checkout_card' });
                              if (data.session?.user?.email) setSessionEmail(data.session.user.email);
                              else setAccountNote('Te enviamos un correo para confirmar tu cuenta. Cuando ingreses, vuelve aquí y elige tarjeta.');
                            } catch (err: any) {
                              alert(err.message || 'No se pudo crear la cuenta');
                            } finally {
                              setIsLoading(false);
                            }
                          }} className="space-y-4">
                            <p className="text-slate-600 text-center mb-2">Para pagar con tarjeta crea tu cuenta. El cobro se confirma con Izipay y tu plan se activa solo.</p>
                            <div>
                              <label className="block text-sm font-bold text-slate-700 mb-1">Nombre de tu negocio</label>
                              <input name="businessName" value={formData.businessName} onChange={handleInputChange} required className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500" placeholder="Ej. Mi Tiendita" />
                            </div>
                            <div>
                              <label className="block text-sm font-bold text-slate-700 mb-1">Nombre completo</label>
                              <input name="ownerName" value={formData.ownerName} onChange={handleInputChange} required className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500" />
                            </div>
                            <div>
                              <label className="block text-sm font-bold text-slate-700 mb-1">Correo electrónico</label>
                              <input type="email" name="email" value={formData.email} onChange={handleInputChange} required className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500" />
                            </div>
                            <div>
                              <label className="block text-sm font-bold text-slate-700 mb-1">Contraseña</label>
                              <input type="password" name="password" value={formData.password} onChange={handleInputChange} required minLength={6} className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500" />
                            </div>
                            {accountNote && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{accountNote}</p>}
                            <button type="submit" disabled={isLoading} className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl disabled:opacity-70">
                              {isLoading ? 'Creando cuenta…' : 'Crear cuenta y pagar con tarjeta'}
                            </button>
                            <Link to="/auth" className="block text-center text-sm font-semibold text-indigo-600">¿Ya tienes cuenta? Ingresa</Link>
                          </form>
                        ) : (
                          <IzipayCardForm
                            plan={selectedPlan.name}
                            billing="mensual"
                            businessName={formData.businessName || undefined}
                            onResult={(result) => {
                              if (result.status === 'Rechazado') {
                                alert('El banco no aprobó el pago. Puedes intentar con otra tarjeta o pagar con Yape o Plin.');
                                return;
                              }
                              if (result.status === 'Aprobado') {
                                gaTrack('purchase', { currency: 'PEN', value: result.amount, plan: result.plan, transaction_id: result.orderId });
                                setPaidHow('card');
                              } else {
                                setPaidHow('card-wait');
                              }
                              setStep('success');
                            }}
                          />
                        )}
                      </div>
                    ) : (
                    <>
                      {paymentSettings.configured ? (
                        <div className="text-center mb-8">
                          <p className="text-slate-600 font-medium mb-4">Realiza el pago por <strong>{paymentMethod}</strong> a estos datos:</p>
                          <div className="inline-block rounded-2xl border-2 border-indigo-100 bg-indigo-50 px-6 py-4 text-left">
                            <p className="text-sm text-slate-500">A nombre de</p>
                            <p className="font-bold text-slate-900">{paymentSettings.companyName}</p>
                            <p className="text-sm text-slate-500 mt-2">Número</p>
                            <p className="font-black text-xl text-indigo-700 tracking-wide">{paymentSettings.accountNumber}</p>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center mb-8">
                          <p className="text-lg font-bold text-slate-900 mb-2">Coordina tu pago por WhatsApp</p>
                          <p className="text-slate-600 mb-5">Escríbenos y te enviamos los datos para pagar con <strong>{paymentMethod || 'Yape, Plin o transferencia'}</strong>. Luego sube aquí tu comprobante.</p>
                          {WHATSAPP_ENABLED && (
                            <a href={whatsappLink(`Hola, quiero pagar el plan ${selectedPlan?.name || ''} de WowSmart con ${paymentMethod || 'Yape/Plin'}`)} target="_blank" rel="noopener noreferrer" className="inline-block px-6 py-3 rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] text-white font-bold shadow-sm">
                              Coordinar por WhatsApp
                            </a>
                          )}
                        </div>
                      )}

                      <div className="border-t border-slate-100 pt-8">
                        <label className="block text-sm font-bold text-slate-700 mb-4 text-center">Sube tu comprobante de pago</label>
                        <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center hover:bg-slate-50 transition-colors cursor-pointer mb-6 relative group">
                          <input type="file" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                          <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2 group-hover:text-indigo-500 transition-colors" />
                          <p className="text-sm font-medium text-slate-600">Haz clic para seleccionar archivo</p>
                          <p className="text-xs text-slate-400 mt-1">PNG, JPG o PDF (Max. 5MB)</p>
                        </div>
                        <button 
                          onClick={handlePaymentSubmit}
                          disabled={isLoading}
                          className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition-all flex justify-center items-center gap-2 disabled:opacity-70"
                        >
                          {isLoading ? (
                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          ) : (
                            'He realizado el pago'
                          )}
                        </button>
                      </div>
                    </>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* Step 4: Register Account */}
            {step === 'register' && (
              <motion.div
                key="register"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden p-8">
                  <div className="text-center mb-8">
                    <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>
                    <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-2">¡Pago Confirmado!</h2>
                    <p className="text-slate-500 font-medium">Solo falta crear tu cuenta para comenzar a usar WowSmart.</p>
                  </div>
                  
                  <div className="mb-8 pb-8 border-b border-slate-200">
                    <label className="block text-sm font-bold text-slate-700 mb-2">Nombre de tu Negocio <span className="text-red-500">*</span></label>
                    <input 
                      type="text" 
                      name="businessName"
                      value={formData.businessName}
                      onChange={handleInputChange}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-slate-700 font-medium"
                      placeholder="Ej. Mi Tiendita"
                      required
                    />
                  </div>
                  
                  <form onSubmit={handleRegisterSubmit} className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1">Nombre Completo</label>
                      <input 
                        type="text" 
                        name="ownerName"
                        value={formData.ownerName}
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1">Correo Electrónico</label>
                      <input 
                        type="email" 
                        name="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1">Contraseña</label>
                      <input 
                        type="password" 
                        name="password"
                        value={formData.password}
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                        required
                        minLength={6}
                      />
                    </div>
                    
                    <button 
                      type="submit"
                      disabled={isLoading}
                      className="w-full mt-4 py-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-md transition-all flex justify-center items-center gap-2 disabled:opacity-70"
                    >
                      {isLoading ? (
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      ) : (
                        'Crear cuenta y Finalizar'
                      )}
                    </button>
                  </form>
                </div>
              </motion.div>
            )}

            {/* Step 5: Success / Validation Pending */}
            {step === 'success' && (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden p-10 text-center"
              >
                <div className="w-24 h-24 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <div className="w-16 h-16 bg-amber-200 rounded-full flex items-center justify-center animate-pulse">
                     <ShieldCheck className="w-8 h-8 text-amber-600" />
                  </div>
                </div>
                
                <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight mb-4">
                  {paidHow === 'card' ? 'Pago confirmado' : paidHow === 'card-wait' ? 'Estamos confirmando tu pago' : 'Cuenta Creada'}
                </h2>
                
                <div className="bg-slate-50 border border-slate-100 p-6 rounded-2xl mb-8 text-left max-w-sm mx-auto">
                   <div className="flex justify-between mb-2">
                     <span className="text-slate-500 font-medium">Estado:</span>
                     {paidHow === 'card' ? (
                       <span className="font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded text-xs uppercase tracking-wider">Activa</span>
                     ) : (
                       <span className="font-bold text-amber-600 bg-amber-100 px-2 py-0.5 rounded text-xs uppercase tracking-wider">Pendiente</span>
                     )}
                   </div>
                   <div className="flex justify-between mb-2">
                     <span className="text-slate-500 font-medium">Empresa:</span>
                     <span className="font-bold text-slate-800">{formData.businessName || 'Tu Negocio'}</span>
                   </div>
                   <div className="flex justify-between">
                     <span className="text-slate-500 font-medium">Suscripción:</span>
                     <span className={`font-bold ${paidHow === 'card' ? 'text-emerald-700' : 'text-slate-400'}`}>
                       {paidHow === 'card' ? `Plan ${selectedPlan.name}` : 'No activa (Bloqueada)'}
                     </span>
                   </div>
                </div>

                <p className="text-slate-600 mb-8 max-w-md mx-auto leading-relaxed">
                  {paidHow === 'card' ? (
                    <>Izipay confirmó tu pago. Tu plan ya está activo. Si aún no creaste tu negocio, el siguiente paso es dejarlo listo en el panel.</>
                  ) : paidHow === 'card-wait' ? (
                    <>Recibimos la respuesta del banco. Activamos el plan solo cuando Izipay confirma que el pago quedó como pagado. Si el cargo se realizó, no hace falta que subas un voucher.</>
                  ) : (
                    <>Hemos recibido tu comprobante de pago. Nuestro equipo lo está verificando y <strong>activará tu cuenta en breve</strong>. Recibirás una notificación por correo y WhatsApp cuando esté listo.</>
                  )}
                </p>

                <Link 
                  to="/dashboard"
                  className="inline-block py-3.5 px-8 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-all"
                >
                  Ir al panel de control
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
