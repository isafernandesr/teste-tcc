from datetime import datetime
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy

app = Flask(__name__)
CORS(app)  # Permite que o Angular (porta 4200) acesse o Flask (porta 5000)

# Configuração do banco de dados SQLite
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///patrimonitor.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)


# ==========================================
# MODELOS DO BANCO DE DADOS
# ==========================================


class Patrimonio(db.Model):
  id = db.Column(db.Integer, primary_key=True)
  numero_identificacao = db.Column(db.String(50), unique=True, nullable=False)
  nome = db.Column(db.String(120), nullable=False)
  localizacao = db.Column(db.String(120), nullable=False)
  estado_conservacao = db.Column(
      db.String(50), nullable=False
  )  # Bom, Regular, Danificado
  observacoes = db.Column(db.Text, default='')
  conferido = db.Column(db.Boolean, default=False)
  data_ultima_conferencia = db.Column(db.String(50), default='Nunca conferido')

  def to_dict(self):
    return {
        'id': self.id,
        'numero_identificacao': self.numero_identificacao,
        'nome': self.nome,
        'localizacao': self.localizacao,
        'estado_conservacao': self.estado_conservacao,
        'observacoes': self.observacoes,
        'conferido': self.conferido,
        'data_ultima_conferencia': self.data_ultima_conferencia,
    }


class MaterialConsumo(db.Model):
  id = db.Column(db.Integer, primary_key=True)
  nome = db.Column(db.String(120), nullable=False)
  categoria = db.Column(db.String(50), nullable=False)  # Limpeza ou Pedagogico
  quantidade = db.Column(db.Integer, nullable=False, default=0)
  localizacao = db.Column(
      db.String(100), nullable=False
  )  # Apoio, Almoxarifado, DML
  detalhes_uso = db.Column(db.Text, default='')  # Cores, indicações de uso

  def to_dict(self):
    return {
        'id': self.id,
        'nome': self.nome,
        'categoria': self.categoria,
        'quantidade': self.quantidade,
        'localizacao': self.localizacao,
        'detalhes_uso': self.detalhes_uso,
    }


# ==========================================
# ROTAS - BENS PERMANENTES (PATRIMÔNIOS)
# ==========================================


@app.route('/api/patrimonios', methods=['GET'])
def listar_patrimonios():
  busca = request.args.get('busca', '').strip()
  if busca:
    itens = Patrimonio.query.filter(
        (Patrimonio.nome.ilike(f'%{busca}%'))
        | (Patrimonio.numero_identificacao.ilike(f'%{busca}%'))
        | (Patrimonio.localizacao.ilike(f'%{busca}%'))
    ).all()
  else:
    itens = Patrimonio.query.all()
  return jsonify([item.to_dict() for item in itens])


@app.route('/api/patrimonios/<int:id>', methods=['GET'])
def obter_patrimonio(id):
  item = Patrimonio.query.get_or_404(id)
  return jsonify(item.to_dict())


@app.route('/api/patrimonios/codigo/<string:codigo>', methods=['GET'])
def obter_patrimonio_por_codigo(codigo):
  item = Patrimonio.query.filter_by(numero_identificacao=codigo).first()
  if not item:
    return jsonify({'erro': 'Patrimônio não encontrado'}), 404
  return jsonify(item.to_dict())


@app.route('/api/patrimonios', methods=['POST'])
def cadastrar_patrimonio():
  dados = request.json
  if (
      not dados.get('numero_identificacao')
      or not dados.get('nome')
      or not dados.get('localizacao')
      or not dados.get('estado_conservacao')
  ):
    return jsonify({'erro': 'Preencha todos os campos obrigatórios.'}), 400

  existente = Patrimonio.query.filter_by(
      numero_identificacao=dados['numero_identificacao']
  ).first()
  if existente:
    return jsonify({'erro': 'Já existe um patrimônio com esse número.'}), 400

  novo = Patrimonio(
      numero_identificacao=dados['numero_identificacao'],
      nome=dados['nome'],
      localizacao=dados['localizacao'],
      estado_conservacao=dados['estado_conservacao'],
      observacoes=dados.get('observacoes', ''),
  )
  db.session.add(novo)
  db.session.commit()
  return jsonify(novo.to_dict()), 201


@app.route('/api/patrimonios/<int:id>', methods=['PUT'])
def editar_patrimonio(id):
  item = Patrimonio.query.get_or_404(id)
  dados = request.json

  item.numero_identificacao = dados.get(
      'numero_identificacao', item.numero_identificacao
  )
  item.nome = dados.get('nome', item.nome)
  item.localizacao = dados.get('localizacao', item.localizacao)
  item.estado_conservacao = dados.get(
      'estado_conservacao', item.estado_conservacao
  )
  item.observacoes = dados.get('observacoes', item.observacoes)

  db.session.commit()
  return jsonify(item.to_dict())


@app.route('/api/patrimonios/<int:id>/conferir', methods=['POST'])
def conferir_patrimonio(id):
  item = Patrimonio.query.get_or_404(id)
  dados = request.json or {}

  if 'estado_conservacao' in dados:
    item.estado_conservacao = dados['estado_conservacao']
  if 'observacoes' in dados:
    item.observacoes = dados['observacoes']

  item.conferido = True
  item.data_ultima_conferencia = datetime.now().strftime('%d/%m/%Y %H:%M')

  db.session.commit()
  return jsonify(item.to_dict())


@app.route('/api/patrimonios/<int:id>', methods=['DELETE'])
def excluir_patrimonio(id):
  item = Patrimonio.query.get_or_404(id)
  db.session.delete(item)
  db.session.commit()
  return jsonify({'mensagem': 'Patrimônio excluído com sucesso.'})


# ==========================================
# ROTAS - BENS DE CONSUMO (PROFESSORES / TERCEIRIZADOS)
# ==========================================


@app.route('/api/materiais', methods=['GET'])
def listar_materiais():
  categoria = request.args.get('categoria', '').strip()
  busca = request.args.get('busca', '').strip()

  query = MaterialConsumo.query
  if categoria:
    query = query.filter_by(categoria=categoria)
  if busca:
    query = query.filter(MaterialConsumo.nome.ilike(f'%{busca}%'))

  return jsonify([m.to_dict() for m in query.all()])


@app.route('/api/materiais', methods=['POST'])
def cadastrar_material():
  dados = request.json
  novo = MaterialConsumo(
      nome=dados['nome'],
      categoria=dados['categoria'],
      quantidade=dados.get('quantidade', 0),
      localizacao=dados['localizacao'],
      detalhes_uso=dados.get('detalhes_uso', ''),
  )
  db.session.add(novo)
  db.session.commit()
  return jsonify(novo.to_dict()), 201


# ==========================================
# INICIALIZAÇÃO DO BANCO E DADOS DE TESTE
# ==========================================


def popular_dados_iniciais():
  if Patrimonio.query.count() == 0:
    exemplos_patrimonio = [
        Patrimonio(
            numero_identificacao='IFRN-2026-001',
            nome='Computador Desktop Dell OptiPlex',
            localizacao='Laboratório de Informática 01',
            estado_conservacao='Bom',
            observacoes='Monitor e teclado funcionando perfeitamente.',
        ),
        Patrimonio(
            numero_identificacao='IFRN-2026-002',
            nome='Projetor Multimídia Epson',
            localizacao='Sala de Aula 04',
            estado_conservacao='Regular',
            observacoes='Lâmpada com brilho um pouco fraco.',
        ),
        Patrimonio(
            numero_identificacao='IFRN-2026-003',
            nome='Ar-Condicionado Split 18000 BTUs',
            localizacao='Auditório',
            estado_conservacao='Danificado',
            observacoes='Não está gelando; aguardando manutenção.',
        ),
    ]
    db.session.add_all(exemplos_patrimonio)

  if MaterialConsumo.query.count() == 0:
    exemplos_materiais = [
        MaterialConsumo(
            nome='Piloto para Quadro Branco',
            categoria='Pedagogico',
            quantidade=15,
            localizacao='Apoio',
            detalhes_uso='Cores disponíveis: Azul, Preto e Vermelho.',
        ),
        MaterialConsumo(
            nome='Cartolina Escolar',
            categoria='Pedagogico',
            quantidade=30,
            localizacao='Almoxarifado',
            detalhes_uso='Cores: Branca, Amarela e Verde.',
        ),
        MaterialConsumo(
            nome='Detergente Neutro 5L',
            categoria='Limpeza',
            quantidade=4,
            localizacao='Depósito de Limpeza (DML)',
            detalhes_uso=(
                'Diluir 100ml para cada 5 litros de água na limpeza de pisos.'
            ),
        ),
        MaterialConsumo(
            nome='Álcool Líquido 70%',
            categoria='Limpeza',
            quantidade=0,
            localizacao='Almoxarifado',
            detalhes_uso='Indicado para higienização de bancadas e mesas.',
        ),
    ]
    db.session.add_all(exemplos_materiais)

  db.session.commit()


if __name__ == '__main__':
  with app.app_context():
    db.create_all()
    popular_dados_iniciais()
  app.run(debug=True, port=5000)