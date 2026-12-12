import {Component, ErrorInfo, ReactNode} from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi gangguan saat memuat data aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Terjadi gangguan tak terduga atau akses data ditolak oleh sistem keamanan.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly =
          'Akses akun belum terverifikasi atau izin peran telah diubah oleh Operator. Silakan muat ulang dan masuk kembali.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Kuota harian database sedang penuh dan akan pulih otomatis pada hari berikutnya.';
      }

      return (
        <div className="flex min-h-screen items-center justify-center bg-[#EEF7F2] p-4">
          <div className="w-full max-w-md rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-lg">
            <h2 className="text-lg font-bold text-[#0B5D3B]">RADIG-MADITA</h2>
            <p className="mt-2 text-sm text-slate-600">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#0B5D3B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#094C30]"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
