Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  # Render dynamic PWA files from app/views/pwa/* (remember to link manifest in application.html.erb)
  # get "manifest" => "rails/pwa#manifest", as: :pwa_manifest
  # get "service-worker" => "rails/pwa#service_worker", as: :pwa_service_worker

  # Authentication: Rails 8 session-based. There is no sign-up: accounts are
  # by invitation only (InvitesController, below).
  resource :session

  # Passwords. There is no email, so no emailed reset: a signed-in user changes
  # theirs on the account page, and someone locked out follows a link an admin
  # made for them, /recover#<token> (PasswordRecoveriesController).
  get   "/account/password", to: "account_passwords#edit", as: :account_password
  patch "/account/password", to: "account_passwords#update"
  get   "/recover", to: "password_recoveries#show", as: :recover_password
  post  "/recover", to: "password_recoveries#claim", as: :claim_recovery
  patch "/recover", to: "password_recoveries#update"

  # Admins: every account. And an admin's reset link for someone locked out.
  resources :users, only: %i[ index ] do
    resource :recovery_link, controller: "password_recoveries", only: %i[ create destroy ]
  end

  # Admins: groups, and who is in them.
  resources :groups, only: %i[ index show create update destroy ] do
    resources :members, controller: "group_users", only: %i[ create destroy ]
  end

  # Invitations, the only way to get an account. Admins send them from
  # /invites; the invited person follows /invites/accept#<token> (see
  # InvitesController for why the fragment).
  get   "/invites/accept", to: "invites#accept", as: :accept_invite
  post  "/invites/accept", to: "invites#claim", as: :claim_invite
  patch "/invites/accept", to: "invites#complete"
  resources :invites, only: %i[ index create destroy ] do
    member do
      post :resend
    end
  end

  # The signed-in user's own account. One plain page; this app has no
  # annotation dashboard and no tables to put it in.
  get "/account", to: "users#show", as: :account

  # Act it Out's container pages (ActItOutController): the choice of version,
  # and each version's page.
  get "/act_it_out", to: "act_it_out#index", as: :act_it_out
  get "/act_it_out/:version", to: "act_it_out#show", as: :act_it_out_version, constraints: { version: /[ab]/ }

  # What a version's page records (ReadingSessionsController): a reading
  # session begun, its takes, events and answers, and its finish. And a take's
  # audio, where it's kept here.
  post "/act_it_out/:version/reading_sessions", to: "reading_sessions#create", as: :act_it_out_reading_sessions,
       constraints: { version: /[ab]/ }
  scope "/act_it_out/reading_sessions/:id", controller: :reading_sessions, as: :act_it_out_reading_session do
    post :takes
    post :events
    post :answers
    post :finish
    get "takes/:filename/audio", action: :audio, as: :take_audio, constraints: { filename: /[^\/]+/ }
  end

  # Short-lived S3 credentials through Cognito, for uploading takes from the
  # browser when AUDIO_STORAGE is s3 (CognitoTokenController, as ugain's).
  post "/token", to: "cognito_token#get_credentials"

  get "/dashboard", to: "pages#dashboard", as: :dashboard

  root "pages#home"
end
