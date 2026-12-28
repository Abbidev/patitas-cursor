; Al actualizar o desinstalar se cierra la app de golpe: devuelve el cursor normal de Windows
!macro customInstall
  System::Call 'user32::SystemParametersInfoW(i 0x57, i 0, p 0, i 0)'
!macroend
!macro customUnInstall
  System::Call 'user32::SystemParametersInfoW(i 0x57, i 0, p 0, i 0)'
!macroend
