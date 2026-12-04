//! Temas compartidos de Nexo World (@nexo/theme): la carpeta común `<raíz de Nexo>/datos/themes`.
//! La raíz se calcula al arrancar, nunca se escribe a mano, para que Nexo siga siendo portable
//! (regla «Datos» de nexo-core/reglas/stack.md). Misma lógica que `raiz_nexo()` de la plantilla
//! nexo-app y que `buscarRaizNexo` de @nexo/theme.

use std::path::{Path, PathBuf};

/// `NEXO_HOME` si está definida; si no, la primera carpeta, subiendo desde `inicio`, con el
/// marcador `nexo.root` o con `datos/` y `proyectos/`.
pub fn raiz_nexo(nexo_home: Option<PathBuf>, inicio: &Path, existe: impl Fn(&Path) -> bool) -> Option<PathBuf> {
    if let Some(raiz) = nexo_home {
        return Some(raiz);
    }
    inicio
        .ancestors()
        .find(|d| existe(&d.join("nexo.root")) || (existe(&d.join("datos")) && existe(&d.join("proyectos"))))
        .map(Path::to_path_buf)
}

/// Carpeta de temas de esta instalación: desde el ejecutable (en desarrollo, desde el proyecto).
pub fn temas_dir() -> Option<PathBuf> {
    let inicio = if cfg!(debug_assertions) {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
    } else {
        std::env::current_exe().ok()?.parent()?.to_path_buf()
    };
    raiz_nexo(std::env::var_os("NEXO_HOME").map(PathBuf::from), &inicio, |p| p.exists())
        .map(|raiz| raiz.join("datos").join("themes"))
}

/// La interfaz pide aquí la carpeta de temas para dársela a `almacenTauri`.
#[tauri::command]
pub fn ruta_temas() -> Option<String> {
    temas_dir().map(|p| p.to_string_lossy().replace('\\', "/"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn disco(rutas: &[&str]) -> impl Fn(&Path) -> bool {
        let rutas: Vec<PathBuf> = rutas.iter().map(PathBuf::from).collect();
        move |p| rutas.iter().any(|r| r == p)
    }

    #[test]
    fn nexo_home_manda() {
        let raiz = raiz_nexo(Some(PathBuf::from("F:/Nexo")), Path::new("E:/x"), disco(&[]));
        assert_eq!(raiz, Some(PathBuf::from("F:/Nexo")));
    }

    #[test]
    fn sube_hasta_datos_y_proyectos() {
        let existe = disco(&["D:/NexoWorld/datos", "D:/NexoWorld/proyectos"]);
        let raiz = raiz_nexo(None, Path::new("D:/NexoWorld/proyectos/nexo-dot/apps"), existe);
        assert_eq!(raiz, Some(PathBuf::from("D:/NexoWorld")));
    }

    #[test]
    fn o_hasta_el_marcador() {
        let raiz = raiz_nexo(None, Path::new("E:/Nexo/bin/dot"), disco(&["E:/Nexo/nexo.root"]));
        assert_eq!(raiz, Some(PathBuf::from("E:/Nexo")));
    }

    #[test]
    fn sin_raiz_no_hay_carpeta() {
        assert_eq!(raiz_nexo(None, Path::new("C:/Program Files/app"), disco(&[])), None);
    }
}
