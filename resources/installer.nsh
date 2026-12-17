!macro customInstall
  # An in-app upgrade must never offer to move the user's library.
  ${if} ${isUpdated}
    Goto bookshelf_done
  ${endif}
  IfSilent bookshelf_done
  SetShellVarContext current
  IfFileExists "$APPDATA\BookShelf\library\catalog.json" bookshelf_existing bookshelf_done
  bookshelf_existing:
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON1 "Se ha detectado una biblioteca de BookShelf. ¿Quieres conservar tus datos? (Sí: conservar; No: instalación limpia)" IDYES bookshelf_done
    MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "La instalación limpia apartará tu biblioteca actual. ¿Confirmas?" IDNO bookshelf_done
    StrCpy $0 "$APPDATA\BookShelf\library-before-install"
    IfFileExists "$0\*.*" bookshelf_conflict
    ClearErrors
    Rename "$APPDATA\BookShelf\library" "$0"
    IfErrors bookshelf_conflict bookshelf_done
  bookshelf_conflict:
    MessageBox MB_OK|MB_ICONEXCLAMATION "No se pudo apartar la biblioteca. Se conservarán tus datos."
  bookshelf_done:
!macroend
