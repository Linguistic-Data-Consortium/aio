Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  # Render dynamic PWA files from app/views/pwa/* (remember to link manifest in application.html.erb)
  # get "manifest" => "rails/pwa#manifest", as: :pwa_manifest
  # get "service-worker" => "rails/pwa#service_worker", as: :pwa_service_worker

  # Authentication: Rails 8 session-based, with activation.
  resource :session
  resources :passwords, param: :token
  resources :account_activations, only: %i[ edit ]

  # Sign-up. **Two paths reach users#create**: /signup, which is what the form
  # posts to, and POST /users from `resources :users`. Anything added to
  # rate-limit or throttle signup has to cover both, or it is bypassable by
  # posting to the other one.
  get  "/signup", to: "users#new"
  post "/signup", to: "users#create"
  resources :users, only: %i[ new create ] do
    collection do
      get  :unactivated
    end
    member do
      post :activate
    end
  end

  # Admins: groups, and who is in them.
  resources :groups, only: %i[ index show create update destroy ] do
    resources :members, controller: "group_users", only: %i[ create destroy ]
  end

  # Invitations. Admins send them from /invites; the invited person follows
  # /invites/accept#<token> (see InvitesController for why the fragment).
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

  # Where signup lands when the instance sends no mail: an admin has to
  # activate the account by hand, and this page says so.
  get "/awaiting_activation", to: "pages#awaiting_activation", as: :awaiting_activation

  root "pages#home"
end
