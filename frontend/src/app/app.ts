import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Html5Qrcode } from 'html5-qrcode';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, OnDestroy {
  apiUrl = 'http://127.0.0.1:5000/api';

  perfilAtual: 'coordenador' | 'diretor' | 'professor' | 'terceirizado' = 'coordenador';
  abaAtiva: 'patrimonios' | 'cadastro' | 'qrcode' | 'materiais' = 'patrimonios';

  patrimonios: any[] = [];
  materiais: any[] = [];

  termoBuscaPatrimonio = '';
  termoBuscaMaterial = '';

  editandoId: number | null = null;
  formPatrimonio = {
    numero_identificacao: '',
    nome: '',
    localizacao: '',
    estado_conservacao: 'Bom',
    observacoes: ''
  };

  codigoQrInput = '';
  patrimonioEscaneado: any = null;
  erroQr = '';
  qrModalItem: any = null;
  cameraAtiva = false;
  private html5QrCode: Html5Qrcode | null = null;

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.carregarPatrimonios();
    this.carregarMateriais();
  }

  ngOnDestroy() {
    this.pararCamera();
  }

  trocarAba(novaAba: 'patrimonios' | 'cadastro' | 'qrcode' | 'materiais') {
    if (this.abaAtiva === 'qrcode' && novaAba !== 'qrcode') {
      this.pararCamera();
    }
    this.abaAtiva = novaAba;
  }

  mudarPerfil(novoPerfil: any) {
    this.pararCamera();
    this.perfilAtual = novoPerfil;
    if (novoPerfil === 'professor' || novoPerfil === 'terceirizado') {
      this.abaAtiva = 'materiais';
      this.carregarMateriais();
    } else {
      this.abaAtiva = 'patrimonios';
      this.carregarPatrimonios();
    }
  }

  carregarPatrimonios() {
    const url = this.termoBuscaPatrimonio
      ? `${this.apiUrl}/patrimonios?busca=${encodeURIComponent(this.termoBuscaPatrimonio)}`
      : `${this.apiUrl}/patrimonios`;

    this.http.get<any[]>(url).subscribe({
      next: (dados) => {
        this.patrimonios = dados;
        this.cdr.detectChanges();
      },
      error: () => alert('Erro ao conectar com o servidor Flask. Verifique se o python app.py está rodando!')
    });
  }

  abrirNovoCadastro() {
    this.editandoId = null;
    this.formPatrimonio = {
      numero_identificacao: '',
      nome: '',
      localizacao: '',
      estado_conservacao: 'Bom',
      observacoes: ''
    };
    this.trocarAba('cadastro');
  }

  prepararEdicao(item: any) {
    this.editandoId = item.id;
    this.formPatrimonio = { ...item };
    this.trocarAba('cadastro');
  }

  salvarPatrimonio() {
    if (!this.formPatrimonio.numero_identificacao || !this.formPatrimonio.nome || !this.formPatrimonio.localizacao) {
      alert('Preencha os campos obrigatórios: Número, Nome e Localização.');
      return;
    }

    if (this.editandoId) {
      this.http.put(`${this.apiUrl}/patrimonios/${this.editandoId}`, this.formPatrimonio).subscribe({
        next: () => {
          alert('Patrimônio atualizado com sucesso!');
          this.trocarAba('patrimonios');
          this.carregarPatrimonios();
        },
        error: (err) => alert(err.error?.erro || 'Erro ao atualizar patrimônio.')
      });
    } else {
      this.http.post(`${this.apiUrl}/patrimonios`, this.formPatrimonio).subscribe({
        next: () => {
          alert('Patrimônio cadastrado com sucesso!');
          this.trocarAba('patrimonios');
          this.carregarPatrimonios();
        },
        error: (err) => alert(err.error?.erro || 'Erro ao cadastrar patrimônio.')
      });
    }
  }

  excluirPatrimonio(item: any) {
    if (confirm(`Tem certeza que deseja excluir o patrimônio "${item.nome}" (${item.numero_identificacao})?`)) {
      this.http.delete(`${this.apiUrl}/patrimonios/${item.id}`).subscribe({
        next: () => {
          this.carregarPatrimonios();
        }
      });
    }
  }

  gerarUrlQrCode(codigo: string): string {
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(codigo)}`;
  }

  async iniciarCamera() {
    this.erroQr = '';
    this.cameraAtiva = true;

    setTimeout(async () => {
      try {
        this.html5QrCode = new Html5Qrcode('leitor-camera');
        await this.html5QrCode.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (textoLido) => {
            this.codigoQrInput = textoLido;
            this.pararCamera();
            this.buscarPorQrCode(textoLido);
          },
          () => {}
        );
      } catch (err) {
        this.cameraAtiva = false;
        this.erroQr = 'Não foi possível acessar a câmera. Verifique a permissão no navegador ou digite o código manualmente.';
        this.cdr.detectChanges();
      }
    }, 100);
  }

  async pararCamera() {
    if (this.html5QrCode && this.cameraAtiva) {
      try {
        await this.html5QrCode.stop();
        this.html5QrCode.clear();
      } catch (e) {}
    }
    this.cameraAtiva = false;
  }

  buscarPorQrCode(codigoManual?: string) {
    const codigo = (codigoManual || this.codigoQrInput).trim();
    if (!codigo) return;

    this.erroQr = '';
    this.patrimonioEscaneado = null;

    this.http.get(`${this.apiUrl}/patrimonios/codigo/${encodeURIComponent(codigo)}`).subscribe({
      next: (dados) => {
        this.patrimonioEscaneado = dados;
        this.cdr.detectChanges();
      },
      error: () => {
        this.erroQr = `Nenhum patrimônio encontrado com o código "${codigo}".`;
        this.cdr.detectChanges();
      }
    });
  }

  confirmarConferencia() {
    if (!this.patrimonioEscaneado) return;

    this.http.post(`${this.apiUrl}/patrimonios/${this.patrimonioEscaneado.id}/conferir`, {
      estado_conservacao: this.patrimonioEscaneado.estado_conservacao,
      observacoes: this.patrimonioEscaneado.observacoes
    }).subscribe({
      next: (atualizado) => {
        this.patrimonioEscaneado = atualizado;
        this.carregarPatrimonios();
        this.cdr.detectChanges();
        alert('Conferência registrada com sucesso!');
      }
    });
  }

  carregarMateriais() {
    const categoria = this.perfilAtual === 'professor' ? 'Pedagogico'
                    : this.perfilAtual === 'terceirizado' ? 'Limpeza'
                    : '';

    let url = `${this.apiUrl}/materiais?`;
    if (categoria) url += `categoria=${categoria}&`;
    if (this.termoBuscaMaterial) url += `busca=${encodeURIComponent(this.termoBuscaMaterial)}`;

    this.http.get<any[]>(url).subscribe({
      next: (dados) => {
        this.materiais = dados;
        this.cdr.detectChanges();
      }
    });
  }
}