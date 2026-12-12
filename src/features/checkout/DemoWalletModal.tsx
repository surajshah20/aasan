import React, { useState, useEffect } from 'react';
import { useT } from '../../i18n/useT';
import { formatPrice } from '../../lib/money';
import { X, Loader2, CheckCircle2, XCircle, QrCode } from 'lucide-react';
import { Button, Dialog, Input } from '../../ui';

export interface DemoWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  gatewayId: 'esewa' | 'khalti' | 'fonepay' | 'imepay';
  amountNPR: number;
  customerPhone?: string;
  onPaymentSuccess: (method: string) => void;
}

export const DemoWalletModal: React.FC<DemoWalletModalProps> = ({
  isOpen,
  onClose,
  gatewayId,
  amountNPR,
  customerPhone = '9800000000',
  onPaymentSuccess,
}) => {
  const { language } = useT();
  const [step, setStep] = useState<'input' | 'processing' | 'success' | 'failure'>('input');
  const [demoPhone, setDemoPhone] = useState(customerPhone);
  const [demoPin, setDemoPin] = useState('');
  const [failureReason, setFailureReason] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setStep('input');
      setDemoPhone(customerPhone);
      setDemoPin('');
      setFailureReason('');
    }
  }, [isOpen, customerPhone, gatewayId]);

  const providerMeta = {
    esewa: { name: 'eSewa', idLabel: 'eSewa ID / Mobile', pinLabel: 'Demo MPIN', type: 'wallet' },
    khalti: { name: 'Khalti', idLabel: 'Khalti Mobile', pinLabel: 'Demo PIN', type: 'wallet' },
    fonepay: { name: 'Fonepay', idLabel: 'Mobile Banking', pinLabel: 'OTP', type: 'qr' },
    imepay: { name: 'IME Pay', idLabel: 'IME Mobile', pinLabel: 'Demo PIN', type: 'wallet' },
  }[gatewayId];

  const handleStartPayment = (outcome: 'success' | 'failure' | 'insufficient') => {
    setStep('processing');
    setTimeout(() => {
      if (outcome === 'success') {
        setStep('success');
        setTimeout(() => onPaymentSuccess(gatewayId), 700);
      } else {
        setFailureReason(
          outcome === 'insufficient'
            ? 'Insufficient demo balance. Your seats remain held.'
            : 'Simulated gateway rejection. Your seats remain held.'
        );
        setStep('failure');
      }
    }, 900);
  };

  return (
    <Dialog open={isOpen} onClose={step === 'processing' ? undefined : onClose} titleId="demo-wallet-title">
      <div className="space-y-5">
        <div className="flex items-start justify-between pb-3 border-b border-white/[0.08]">
          <div>
            <h2 id="demo-wallet-title" className="text-base font-medium text-[#EDEDED]">
              {providerMeta.name}
            </h2>
            <p className="text-xs text-[#8A8A90] mt-0.5">
              {language === 'ne' ? 'सिमुलेटेड डेमो भुक्तानी' : 'Simulated demo payment'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={step === 'processing'}
            className="p-1 rounded-[8px] text-[#8A8A90] hover:text-[#EDEDED] transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between py-2.5 px-3.5 rounded-[8px] bg-[#17171A] border border-white/[0.08]">
          <span className="text-xs text-[#8A8A90]">
            {language === 'ne' ? 'जम्मा रकम' : 'Amount due'}
          </span>
          <span className="text-base font-medium text-[#EDEDED] tabular-nums">
            {formatPrice(amountNPR, language)}
          </span>
        </div>

        {step === 'input' && (
          <div className="space-y-4">
            {providerMeta.type === 'qr' ? (
              <div className="p-5 rounded-[8px] bg-[#17171A] border border-white/[0.08] flex flex-col items-center text-center gap-2">
                <div className="w-28 h-28 rounded-[8px] bg-[#EDEDED] flex items-center justify-center text-[#0A0A0B]">
                  <QrCode className="w-12 h-12" />
                </div>
                <p className="text-xs text-[#8A8A90]">
                  {language === 'ne' ? 'डेमो QR कोड' : 'Demo QR placeholder'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-[#8A8A90] mb-1">{providerMeta.idLabel}</label>
                  <Input
                    type="text"
                    value={demoPhone}
                    onChange={(e) => setDemoPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8A8A90] mb-1">{providerMeta.pinLabel}</label>
                  <Input
                    type="password"
                    maxLength={6}
                    value={demoPin}
                    onChange={(e) => setDemoPin(e.target.value)}
                    placeholder="••••"
                  />
                </div>
              </div>
            )}

            <Button
              variant="accent"
              size="lg"
              onClick={() => handleStartPayment('success')}
              className="w-full"
            >
              {language === 'ne' ? 'भुक्तानी पुष्टि गर्नुहोस्' : 'Confirm & Pay'} ({formatPrice(amountNPR, language)})
            </Button>

            <div className="pt-3 border-t border-white/[0.08]">
              <p className="text-[11px] text-[#8A8A90] mb-2">Demo controls</p>
              <div className="grid grid-cols-3 gap-2">
                <Button variant="secondary" size="sm" onClick={() => handleStartPayment('success')}>
                  Simulate Success
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleStartPayment('failure')}>
                  Simulate Failure
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleStartPayment('insufficient')}>
                  Insufficient Bal.
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 'processing' && (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#F5B335]" />
            <p className="text-sm text-[#EDEDED]">
              {language === 'ne' ? 'प्रक्रियामा छ...' : 'Processing demo payment...'}
            </p>
          </div>
        )}

        {step === 'success' && (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#F5B335]" />
            <p className="text-sm font-medium text-[#EDEDED]">
              {language === 'ne' ? 'भुक्तानी सफल भयो' : 'Payment received (demo)'}
            </p>
          </div>
        )}

        {step === 'failure' && (
          <div className="py-6 flex flex-col items-center justify-center gap-3 text-center">
            <XCircle className="w-8 h-8 text-[#8A8A90]" />
            <p className="text-sm font-medium text-[#EDEDED]">
              {language === 'ne' ? 'भुक्तानी असफल भयो' : 'Payment failed'}
            </p>
            <p className="text-xs text-[#8A8A90] max-w-xs">{failureReason}</p>
            <div className="flex items-center gap-2 w-full pt-2">
              <Button variant="secondary" size="sm" onClick={() => setStep('input')} className="flex-1">
                Retry
              </Button>
              <Button variant="ghost" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
};
