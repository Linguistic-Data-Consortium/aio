Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  # Render dynamic PWA files from app/views/pwa/* (remember to link manifest in application.html.erb)
  # get "manifest" => "rails/pwa#manifest", as: :pwa_manifest
  # get "service-worker" => "rails/pwa#service_worker", as: :pwa_service_worker

  # Authentication (Rails 8 session-based auth), taken from pennsound.
  resource :session
  resources :passwords, param: :token
  resources :account_activations, only: %i[ edit ]

  # Sign-up. Both paths reach users#create — /signup is what the form posts to
  # and what the sibling apps' throttles name, and `resources :users` supplies
  # the rest. Anything rate-limiting signup has to cover **both**, which is a
  # trap recorded in app_comparison/drift.md section 0z.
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

  # The signed-in user's own account. One plain page; this app has no
  # annotation dashboard and no tables to put it in.
  get "/account", to: "users#show", as: :account

  # Where signup lands when the instance sends no mail: an admin has to
  # activate the account by hand, and this page says so.
  get "/awaiting_activation", to: "pages#awaiting_activation", as: :awaiting_activation

  root "pages#home"
end
