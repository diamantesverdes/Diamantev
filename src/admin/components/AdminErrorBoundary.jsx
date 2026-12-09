import { Component } from 'react'

// Error Boundary: si algo falla durante el render (por ejemplo, algo que solo
// ocurre en ciertos navegadores móviles), esto evita que toda la app quede en
// blanco y en su lugar muestra el error real en pantalla para poder diagnosticarlo.
class AdminErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null, info: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Error al renderizar Admin:', error, info)
    this.setState({ info })
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 20, fontFamily: 'sans-serif', maxWidth: 600, margin: '0 auto' }}>
          <h2 style={{ color: '#b03434' }}>⚠️ Ocurrió un error al cargar el panel</h2>
          <p style={{ fontSize: 14 }}>
            Copiá este mensaje y compartilo para poder solucionarlo:
          </p>
          <pre style={{
            background: '#f3ecdd',
            padding: 12,
            borderRadius: 8,
            fontSize: 12,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            border: '1px solid #d8cdb0',
          }}>
            {String(this.state.error && (this.state.error.stack || this.state.error.message || this.state.error))}
          </pre>
          <button
            type="button"
            onClick={() => this.setState({ error: null, info: null })}
            style={{ marginTop: 12, background: '#4a5d3a', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: 6, fontWeight: 600 }}
          >
            Reintentar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export { AdminErrorBoundary }
