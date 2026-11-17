import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  apiUrl = 'http://127.0.0.1:5000/api';

  // Controle de Perfil (User Stories 01 a 13)
  perfilAtual: 'coordenador' | 'diretor' | 'professor' | 'terceirizado' = 'coordenador';

  // Controle de Abas da Tela
  abaAtiva: 'patrimonios' | 'cadastro' | 'qrcode' | 'materiais' = 'patrimonios';

  // Listas de Dados vindas do Backend
  patrimonios: any[] = [];
  materiais: any[] = [];

  // Filtros de Pesquisa
  termoBuscaPatrimonio = '';
  termoBuscaMaterial = '';

  // Formulário de Cadastro / Edição de Patrimônio
  editandoId: number | null = null;
  formPatrimonio = {
    numero_identificacao: '',
    nome: '',
    localizacao: '',
    estado_conservacao: 'Bom',
    observacoes: ''
  };

  // Controle de Leitura / Conferência QR Code
  codigoQrInput = '';
  patrimonioEscaneado: any = null;
  erroQr = '';
  qrModalItem: any = null;

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.carregarPatrimonios();
    this.carregarMateriais();
  }

  // Troca de Perfil de Usuário
  mudarPerfil(novoPerfil: any) {
    this.perfilAtual = novoPerfil;
    if (novoPerfil === 'professor' || novoPerfil === 'terceirizado') {
      this.abaAtiva = 'materiais';
      this.carregarMateriais();
    } else {
      this.abaAtiva = 'patrimonios';
      this.carregarPatrimonios();
    }
  }

  // ==========================================
  // BENS PERMANENTES (PATRIMÔNIOS)
  // ==========================================

  carregarPatrimonios() {
    const url = this.termoBuscaPatrimonio
      ? `${this.apiUrl}/patrimonios?busca=${encodeURIComponent(this.termoBuscaPatrimonio)}`
      : `${this.apiUrl}/patrimonios`;

    this.http.get<any[]>(url).subscribe({
      next: (dados) => this.patrimonios = dados,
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
    this.abaAtiva = 'cadastro';
  }

  prepararEdicao(item: any) {
    this.editandoId = item.id;
    this.formPatrimonio = { ...item };
    this.abaAtiva = 'cadastro';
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
          this.abaAtiva = 'patrimonios';
          this.carregarPatrimonios();
        },
        error: (err) => alert(err.error?.erro || 'Erro ao atualizar patrimônio.')
      });
    } else {
      this.http.post(`${this.apiUrl}/patrimonios`, this.formPatrimonio).subscribe({
        next: () => {
          alert('Patrimônio cadastrado com sucesso!');
          this.abaAtiva = 'patrimonios';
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

  // ==========================================
  // QR CODE E CONFERÊNCIA DE INVENTÁRIO
  // ==========================================

  gerarUrlQrCode(codigo: string): string {
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(codigo)}`;
  }

  buscarPorQrCode(codigoManual?: string) {
    const codigo = (codigoManual || this.codigoQrInput).trim();
    if (!codigo) return;

    this.erroQr = '';
    this.patrimonioEscaneado = null;

    this.http.get(`${this.apiUrl}/patrimonios/codigo/${encodeURIComponent(codigo)}`).subscribe({
      next: (dados) => {
        this.patrimonioEscaneado = dados;
      },
      error: () => {
        this.erroQr = `Nenhum patrimônio encontrado com o código "${codigo}".`;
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
        alert('Conferência registrada com sucesso!');
      }
    });
  }

  // ==========================================
  // BENS DE CONSUMO (PROFESSORES / TERCEIRIZADOS)
  // ==========================================

  carregarMateriais() {
    const categoria = this.perfilAtual === 'professor' ? 'Pedagogico'
                    : this.perfilAtual === 'terceirizado' ? 'Limpeza'
                    : '';

    let url = `${this.apiUrl}/materiais?`;
    if (categoria) url += `categoria=${categoria}&`;
    if (this.termoBuscaMaterial) url += `busca=${encodeURIComponent(this.termoBuscaMaterial)}`;

    this.http.get<any[]>(url).subscribe({
      next: (dados) => this.materiais = dados
    });
  }
}